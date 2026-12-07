import { msg } from "gt-react-native";
import {
  postProcessEnvironmentTranscript,
  type VoiceDraftSnapshot,
  type VoiceInputControllerDependencies,
} from "@t3tools/client-runtime/voice-input";
import { EnvironmentInternalError, type EnvironmentId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import * as Dialog from "../../components/ui/Dialog";
import { m } from "../../i18n/messages";
import { appAtomRegistry } from "../../state/atom-registry";
import { runSpeech } from "./voiceDestination";
import {
  bindVoiceDraft,
  cleanupConnectionAtom,
  transcriptCleanupAtom,
  transcriptCleanupChoice,
  voiceTakeOptions,
  type VoiceDraft,
} from "./voiceSettings";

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
  getDraft: () => VoiceDraft,
): Pick<VoiceInputControllerDependencies, "postProcess" | "onPostProcessingError"> {
  bindVoiceDraft(getDraft);
  const enabled = () => appAtomRegistry.get(transcriptCleanupAtom);
  return {
    postProcess: (transcript, options) => {
      const environmentId = getDraft().environmentId;
      if (environmentId === null) return null;
      const choice = transcriptCleanupChoice();
      // A take that ends before the stored choice has loaded waits for it instead of skipping cleanup.
      if (choice instanceof Promise)
        return choice.then((on) => (on ? clean(environmentId, transcript, options) : transcript));
      return choice ? clean(environmentId, transcript, options) : null;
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
        voiceTakeOptions().cleanup,
        enabled,
      ),
      signal,
      enabled,
    ).then((result) => result.text);
  }
}
