import {
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type ProjectId,
  type SpeechPostProcessingOptions,
  type SpeechTranscriptionOptions,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveSpeechVocabulary } from "@t3tools/shared/speech";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Atom, AsyncResult, AtomRegistry } from "effect/reactivity";
import * as SecureStore from "expo-secure-store";

import { whenProtectedDataAvailable } from "../../lib/protectedData";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations } from "../../state/presentation";
import { environmentSession, sessionHasScope } from "../../state/session";
import { macClientSettings } from "../mac-settings/macSettings";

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

/** The choice, or a promise of it while the stored one loads. */
export function transcriptCleanupChoice(): boolean | Promise<boolean> {
  if (
    appAtomRegistry.get(chosen) === undefined &&
    AsyncResult.isInitial(appAtomRegistry.get(stored))
  )
    return Effect.runPromise(AtomRegistry.getResult(appAtomRegistry, stored)).then(() =>
      appAtomRegistry.get(transcriptCleanupAtom),
    );
  return appAtomRegistry.get(transcriptCleanupAtom);
}

// Same rule as the web client: the draft's own environment, if it can transcribe and we may operate it.
export const cleanupConnectionAtom = Atom.family((id: EnvironmentId) =>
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

export type VoiceDraft = {
  readonly environmentId: EnvironmentId | null;
  readonly projectId: ProjectId | null;
  readonly projectName: string | null;
};

let readDraft = (): VoiceDraft | null => null;
/** The app has one voice session; the transcriber reads the draft it records into from here. */
export function bindVoiceDraft(read: () => VoiceDraft | null) {
  readDraft = read;
}

/** As the web client builds them per take: the cue only when cleanup will run, project words and name from the draft. */
export function voiceTakeOptions(): {
  readonly transcription: SpeechTranscriptionOptions;
  readonly cleanup: SpeechPostProcessingOptions;
} {
  const settings = macClientSettings();
  const draft = readDraft();
  const environmentId = draft?.environmentId ?? null;
  const serverSettings =
    environmentId &&
    appAtomRegistry.get(environmentPresentations.presentationAtom(environmentId))?.serverConfig
      ?.settings;
  const cue =
    environmentId &&
    appAtomRegistry.get(transcriptCleanupAtom) &&
    appAtomRegistry.get(cleanupConnectionAtom(environmentId))
      ? settings.speechCorrectionWord
      : "";
  const { speechCustomWords, speechHints } = resolveSpeechVocabulary({
    personal: settings.speechCustomWords,
    project: serverSettings
      ? resolveProjectSettings(serverSettings, draft?.projectId ?? null).settings
          .speechProjectCustomWords
      : [],
    hints: [cue, draft?.projectName ?? ""],
  });
  const correction = cue.trim() ? { speechCorrectionWord: cue } : {};
  return {
    transcription: {
      speechLanguage: settings.speechLanguage,
      speechTranslateToEnglish: settings.speechTranslateToEnglish,
      speechCustomWords,
      ...(speechHints.length > 0 ? { speechHints } : {}),
      speechRemoveFillerWords: settings.speechRemoveFillerWords,
      ...correction,
      speechSilenceFiltering: settings.speechSilenceFiltering,
    },
    cleanup: {
      speechCustomWords,
      speechPostProcessingPrompt: settings.speechPostProcessingPrompt,
      ...correction,
    },
  };
}
