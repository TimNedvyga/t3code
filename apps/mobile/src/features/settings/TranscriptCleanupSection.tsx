import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import { chooseTranscriptCleanup, transcriptCleanupAtom } from "../voice-input/transcriptCleanup";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";

function save(enabled: boolean, failedTitle: string) {
  try {
    chooseTranscriptCleanup(enabled);
  } catch {
    Dialog.alert(failedTitle);
  }
}

export function TranscriptCleanupSection() {
  const gt = useGT();
  const enabled = useAtomValue(transcriptCleanupAtom);
  const failed = gt`Could not save cleanup choice`;
  return (
    <SettingsSection title={gt`Cleanup`}>
      <SettingsSwitchRow
        label={gt`Clean up transcripts`}
        subtitle={gt`Off by default. Sends the transcript and nearby draft text, never audio, to the cleanup model.`}
        value={enabled}
        onValueChange={(value) => {
          if (!value) return save(false, failed);
          Dialog.confirm({
            title: gt`Clean up transcripts?`,
            message: gt`After each take, the transcript and nearby draft text are sent to the thread’s environment, which runs its cleanup model. Audio is never sent for cleanup.`,
            confirmText: gt`Turn on`,
            onConfirm: () => save(true, failed),
          });
        }}
      />
    </SettingsSection>
  );
}
