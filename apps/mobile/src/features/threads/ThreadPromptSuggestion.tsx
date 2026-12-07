import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";

import { Chip } from "../../components/ui/Chip";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { useServerConfigs } from "../../state/entities";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useEnvironmentQuery } from "../../state/query";
import { useComposerDraftSettings } from "../../state/use-composer-drafts";
import { useQuietThreadStructure } from "../../state/use-thread-detail";
import { useStableCallback } from "../../lib/useStableCallback";
import {
  type HardwareKeyboardCommand,
  useHardwareKeyboardCommand,
} from "../keyboard/hardwareKeyboardCommands";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import {
  acceptedPromptSuggestion,
  offeredPromptSuggestion,
  promptSuggestionChipText,
} from "./promptSuggestion";

/** The provider's predicted next prompt as a chip above the thread composer, under the environment's Labs setting. */
export function ThreadPromptSuggestion(props: {
  readonly environmentId: EnvironmentId;
  readonly thread: EnvironmentThreadShell;
  readonly draft: string;
  readonly attachments: number;
  readonly busy: boolean;
  readonly focused: boolean;
  /** The live draft, after keystrokes still in flight from the native editor. */
  readonly readDraft: () => Promise<string>;
  readonly onAccept: (accepted: NonNullable<ReturnType<typeof acceptedPromptSuggestion>>) => void;
}) {
  const { environmentId, thread } = props;
  // Older servers decode the missing setting as false, so true also proves the method exists.
  const enabled =
    useServerConfigs().get(environmentId)?.settings.promptSuggestionsEnabled === true &&
    thread.latestRun !== null;
  const { data } = useEnvironmentQuery(
    enabled
      ? orchestrationEnvironment.v2.promptSuggestion({
          environmentId,
          input: { threadId: thread.id },
        })
      : null,
  );
  const structure = useQuietThreadStructure(
    enabled ? { environmentId, threadId: thread.id } : null,
  );
  // After /clear the next message starts a session that has not seen what the suggestion refers to.
  const fresh =
    useComposerDraftSettings(scopedThreadKey(environmentId, thread.id)).freshContext === true;
  const text = promptSuggestionChipText(
    offeredPromptSuggestion(data, thread.latestRun, structure?.projection.runs ?? []),
    { ...props, busy: props.busy || fresh },
  );
  return text === null ? null : (
    <SuggestionChip
      text={text}
      acceptsTab={props.focused}
      onAccept={async () => {
        const accepted = acceptedPromptSuggestion(text, await props.readDraft());
        if (accepted !== null) props.onAccept(accepted);
      }}
    />
  );
}

const NO_COMMANDS: ReadonlyArray<HardwareKeyboardCommand> = [];

function SuggestionChip(props: {
  readonly text: string;
  readonly acceptsTab: boolean;
  readonly onAccept: () => void;
}) {
  const { themeAppearance } = useAppearancePreferences();
  const accept = useStableCallback(() => {
    props.onAccept();
    return true;
  });
  // Tab is claimed only from the composer: elsewhere it moves focus or belongs to another field.
  useHardwareKeyboardCommand(props.acceptsTab ? "acceptPromptSuggestion" : NO_COMMANDS, accept);
  return (
    <Animated.View
      className="flex-row pb-2"
      entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(120)}
    >
      <Chip
        glass
        wide
        colorScheme={themeAppearance}
        icon="text.bubble"
        label={props.text}
        onPress={props.onAccept}
      />
    </Animated.View>
  );
}
