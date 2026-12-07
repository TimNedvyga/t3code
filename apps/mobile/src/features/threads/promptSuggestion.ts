import type { ThreadRunSummary } from "@t3tools/client-runtime/state/models";
import { announcedRun } from "@t3tools/client-runtime/state/thread-activity-announcement";
import type { OrchestrationV2PromptSuggestion, OrchestrationV2Run } from "@t3tools/contracts";

/**
 * The suggestion's text while the run that produced it is the thread's latest completed run, as on
 * web: a message promoted to Steer leaves its queued run cancelled before it started, so the check
 * skips to the last run that ran, once the detail's runs include that cancelled run.
 */
export function offeredPromptSuggestion(
  suggestion: OrchestrationV2PromptSuggestion | undefined,
  latestRun: ThreadRunSummary | null,
  runs: ReadonlyArray<OrchestrationV2Run>,
): string | null {
  const run = announcedRun(latestRun, runs);
  const skippedUnseenRun =
    latestRun !== null &&
    run?.runId !== latestRun.runId &&
    !runs.some(
      (candidate) =>
        candidate.id === latestRun.runId &&
        candidate.status === "cancelled" &&
        candidate.startedAt === null,
    );
  return suggestion &&
    !skippedUnseenRun &&
    run?.runId === suggestion.runId &&
    run.status === "completed"
    ? suggestion.text
    : null;
}

/** Offered only to an empty composer with nothing in flight, so it never covers a draft or a turn. */
export function promptSuggestionChipText(
  suggestion: string | null,
  composer: { readonly draft: string; readonly attachments: number; readonly busy: boolean },
): string | null {
  return composer.draft.length === 0 && composer.attachments === 0 && !composer.busy
    ? suggestion
    : null;
}

/** The draft after accepting, caret at the end; null once typing started, so a late Tab never prepends. */
export function acceptedPromptSuggestion(suggestion: string | null, draft: string) {
  return suggestion === null || draft.length > 0
    ? null
    : { text: suggestion, selection: { start: suggestion.length, end: suggestion.length } };
}
