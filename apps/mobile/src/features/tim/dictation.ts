import { useFocusEffect, type NavigationState, type PartialState } from "@react-navigation/native";
import type { VoiceInputState } from "@t3tools/client-runtime/voice-input";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import { useCallback } from "react";

import { findLinkedRoute, updateLinkedRoute } from "../../lib/appLinking";
import { rootNavigationRef } from "../../lib/rootNavigation";
import { isDraftThreadRoute } from "../threads/thread-route-state";

const NEW_TASK_HREF = "/new";
const DICTATE_HREF = "/new?dictate=1";
const NEW_TASK_ROUTES = ["NewTaskProject"];

// Tim's build only (tim.config.ts): what T3Pad's intents, quick actions and Pencil squeeze ask of the app,
// kept by the fork's native module until taken.
const native = Constants.expoConfig?.extra?.timBuild
  ? requireOptionalNativeModule<{
      takeAsks(): Promise<ReadonlyArray<string>>;
      addListener(event: "ask", listener: () => void): { remove(): void };
    }>("T3TimNative")
  : null;

let pending = false; // a take for the next composer on screen
let asked = false; // the next `?dictate` link is ours: another app's link must not turn the microphone on
let composer: (() => void) | null = null; // toggles the take of the focused composer
let link: (href: string) => void = () => {};

/** T3Pad's dictation: toggles a take in the composer on screen; with none, a new task's composer starts one. */
export function requestDictation(): void {
  if (composer) return composer();
  asked = true;
  link(DICTATE_HREF);
}

/** `new?dictate=1` drops its param as it arrives; ours starts a take once the new task's composer shows. */
export function takeDictateLink(
  state: PartialState<NavigationState> | undefined,
): PartialState<NavigationState> | undefined {
  const params = findLinkedRoute(state, NEW_TASK_ROUTES)?.params as
    | Readonly<Record<string, unknown>>
    | undefined;
  if (params?.dictate === undefined) return state;
  pending = asked;
  asked = false;
  const { dictate: _, ...rest } = params;
  return updateLinkedRoute(state, NEW_TASK_ROUTES, (route) => ({ ...route, params: rest }));
}

/** A pending take waits through the new task's screens; going anywhere else drops it. */
export function settlePendingDictation(state: NavigationState | undefined): void {
  const route = state?.routes[state.index];
  if (route && !route.name.startsWith("NewTask") && !isDraftThreadRoute(route)) pending = false;
}

/**
 * The focused composer's toggle; a draft's also starts a pending take, which a thread opened over the new
 * task (a notification tap) must not take before navigation settles. Returns the unregister.
 */
export function registerDictationComposer(toggle: () => void, draft: boolean): () => void {
  composer = toggle;
  if (pending && draft) {
    pending = false;
    toggle();
  }
  return () => {
    if (composer === toggle) composer = null;
  };
}

/** For a composer that owns `useVoiceInputController`. */
export function useDictationRequest(
  voice: { readonly state: VoiceInputState; start(): void; stop(): unknown },
  hidden: boolean,
  draft: boolean,
): void {
  const recording = voice.state.phase === "recording";
  const { start, stop } = voice;
  useFocusEffect(
    useCallback(() => {
      if (hidden) return;
      return registerDictationComposer(recording ? () => void stop() : start, draft);
    }, [hidden, draft, recording, start, stop]),
  );
}

/** `navigate` must queue until navigation is ready: an ask can launch the app. */
export function installTimAsks(navigate: (href: string) => void): () => void {
  link = navigate;
  const unsubscribe = rootNavigationRef.addListener("state", (event) =>
    settlePendingDictation(event.data.state as NavigationState | undefined),
  );
  if (!native) return unsubscribe;
  const take = () =>
    void native.takeAsks().then((asks) => {
      for (const ask of asks) {
        if (ask === "dictate") requestDictation();
        else if (ask === "new") link(NEW_TASK_HREF);
      }
    });
  const subscription = native.addListener("ask", take);
  take();
  return () => {
    unsubscribe();
    subscription.remove();
  };
}
