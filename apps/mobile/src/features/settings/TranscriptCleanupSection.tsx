import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import { macSyncAtom, type MacSync } from "../mac-settings/macSettings";
import { hasMacSettings } from "../mac-settings/macSettingsSync";
import { chooseTranscriptCleanup, transcriptCleanupAtom } from "../voice-input/voiceSettings";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";

function save(enabled: boolean, failedTitle: string) {
  try {
    chooseTranscriptCleanup(enabled);
  } catch {
    Dialog.alert(failedTitle);
  }
}

function useMacSyncLine({ syncedAt, reached }: MacSync) {
  const gt = useGT();
  const time =
    syncedAt === null
      ? ""
      : new Date(syncedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  if (reached === false)
    return syncedAt === null
      ? gt`Mac not reached. Settings were never synced.`
      : gt`Mac not reached. Settings last synced: ${{ time }}`;
  return syncedAt === null
    ? gt`Syncing settings from the Mac…`
    : gt`Settings synced from the Mac: ${{ time }}`;
}

export function TranscriptCleanupSection() {
  const gt = useGT();
  const enabled = useAtomValue(transcriptCleanupAtom);
  const syncLine = useMacSyncLine(useAtomValue(macSyncAtom));
  const failed = gt`Could not save cleanup choice`;
  return (
    <SettingsSection title={gt`Cleanup`} {...(hasMacSettings ? { footer: syncLine } : {})}>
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
