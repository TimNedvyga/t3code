import { msg } from "gt-react-native";
import {
  postProcessEnvironmentTranscript,
  type VoiceDraftSnapshot,
  type VoiceInputControllerDependencies,
} from "@t3tools/client-runtime/voice-input";
import {
  AuthOrchestrationOperateScope,
  DEFAULT_CLIENT_SETTINGS,
  EnvironmentInternalError,
  type EnvironmentId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Atom, AsyncResult, AtomRegistry } from "effect/reactivity";
import * as SecureStore from "expo-secure-store";

import * as Dialog from "../../components/ui/Dialog";
import { m } from "../../i18n/messages";
import { whenProtectedDataAvailable } from "../../lib/protectedData";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations } from "../../state/presentation";
import { environmentSession, sessionHasScope } from "../../state/session";
import { runSpeech } from "./voiceDestination";

// The web client's "Clean up transcripts" consent: per device, off by default.
const key = "t3code.voice.cleanup.v1";
const deviceOnly = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const stored = Atom.make(
  Effect.promise(async () => {
    await whenProtectedDataAvailable();
    return (await SecureStore.getItemAsync(key, deviceOnly).catch(() => null)) === "on";
  }),
).pipe(Atom.keepAlive);
const chosen = Atom.make<boolean | undefined>(undefined).pipe(Atom.keepAlive);
export const transcriptCleanupAtom = Atom.make(
  (get) => get(chosen) ?? AsyncResult.getOrElse(get(stored), () => false),
);

export function chooseTranscriptCleanup(enabled: boolean) {
  // A failed save must not leave cleanup on for this session.
  appAtomRegistry.set(chosen, false);
  SecureStore.setItem(key, enabled ? "on" : "off", deviceOnly);
  appAtomRegistry.set(chosen, enabled);
}

// Same rule as the web client: the draft's own environment, if it can transcribe and we may operate it.
const cleanupConnectionAtom = Atom.family((id: EnvironmentId) =>
  Atom.make((get) => {
    const environment = get(environmentPresentations.presentationAtom(id));
    const capabilities = environment?.serverConfig?.environment.capabilities;
    if (
      environment?.connection.phase !== "connected" ||
      !(capabilities?.voiceTranscription || capabilities?.cloudVoiceTranscription) ||
      !sessionHasScope(get(environmentSession.sessionStateAtom(id)), AuthOrchestrationOperateScope)
    )
      return null;
    return Option.getOrNull(get(environmentSession.preparedConnectionValueAtom(id)));
  }),
);

// Only the text around the insertion point goes to the cleanup model.
function cleanupContext({ text, selection }: VoiceDraftSnapshot) {
  const limit = 1_024;
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  const before = text.slice(Math.max(0, start - limit), start);
  const selected = text.slice(start, Math.min(end, start + limit));
  return {
    text: before + selected + text.slice(end, end + limit),
    selection: { start: before.length, end: before.length + selected.length },
  };
}

const isEnvironmentInternalError = Schema.is(EnvironmentInternalError);

export function createTranscriptCleanup(
  getEnvironmentId: () => EnvironmentId | null,
): Pick<VoiceInputControllerDependencies, "postProcess" | "onPostProcessingError"> {
  const enabled = () => appAtomRegistry.get(transcriptCleanupAtom);
  const loaded = Effect.runPromise(AtomRegistry.getResult(appAtomRegistry, stored));
  return {
    postProcess: (transcript, options) => {
      const environmentId = getEnvironmentId();
      if (environmentId === null) return null;
      // A take that ends before the stored choice has loaded waits for it instead of skipping cleanup.
      if (
        appAtomRegistry.get(chosen) === undefined &&
        AsyncResult.isInitial(appAtomRegistry.get(stored))
      )
        return loaded.then(() =>
          enabled() ? clean(environmentId, transcript, options) : transcript,
        );
      return enabled() ? clean(environmentId, transcript, options) : null;
    },
    onPostProcessingError: (error) => {
      const added = m(msg("The original transcript was added."));
      const detail = isEnvironmentInternalError(error) ? error.detail : undefined;
      Dialog.alert(m(msg("Transcript cleanup failed")), detail ? `${detail} ${added}` : added);
    },
  };

  function clean(
    environmentId: EnvironmentId,
    transcript: string,
    { signal, draft }: { readonly signal: AbortSignal; readonly draft: VoiceDraftSnapshot },
  ) {
    const prepared = appAtomRegistry.get(cleanupConnectionAtom(environmentId));
    if (!prepared)
      return Promise.reject(
        new Error(m(msg("The draft's environment is unavailable for transcript cleanup."))),
      );
    return runSpeech(
      postProcessEnvironmentTranscript(
        prepared,
        transcript,
        cleanupContext(draft),
        {
          speechCustomWords: DEFAULT_CLIENT_SETTINGS.speechCustomWords,
          speechPostProcessingPrompt: DEFAULT_CLIENT_SETTINGS.speechPostProcessingPrompt,
        },
        enabled,
      ),
      signal,
      enabled,
    ).then((result) => result.text);
  }
}
