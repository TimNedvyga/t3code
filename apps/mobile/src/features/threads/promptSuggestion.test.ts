import type { ThreadRunSummary } from "@t3tools/client-runtime/state/models";
import {
  MessageId,
  RunId,
  type OrchestrationV2Run,
  type OrchestrationV2RunStatus,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";
import { v2Projection } from "../../../../../packages/client-runtime/src/state/orchestrationV2TestFixtures";
import {
  acceptedPromptSuggestion,
  offeredPromptSuggestion,
  promptSuggestionChipText,
} from "./promptSuggestion";

const now = DateTime.makeUnsafe("2026-12-07T10:00:00.000Z");

function run(id: string, ordinal: number, status: OrchestrationV2RunStatus): OrchestrationV2Run {
  return {
    id: RunId.make(id),
    threadId: v2Projection.thread.id,
    ordinal,
    providerInstanceId: v2Projection.thread.providerInstanceId,
    modelSelection: v2Projection.thread.modelSelection,
    providerThreadId: null,
    userMessageId: MessageId.make(`message-${id}`),
    rootNodeId: null,
    activeAttemptId: null,
    status,
    requestedAt: now,
    startedAt: status === "queued" || status === "cancelled" ? null : now,
    completedAt: status === "completed" ? now : null,
    checkpointId: null,
    contextHandoffId: null,
  };
}

function latest(id: string, status: OrchestrationV2RunStatus, started = true): ThreadRunSummary {
  const at = "2026-12-07T10:00:00.000Z";
  return {
    runId: RunId.make(id),
    status,
    requestedAt: at,
    startedAt: started ? at : null,
    completedAt: status === "completed" ? at : null,
    assistantMessageId: null,
  };
}

const suggestion = { runId: RunId.make("run-1"), text: "Run the tests" };

describe("offeredPromptSuggestion", () => {
  it("offers the suggestion of the latest completed run", () => {
    expect(
      offeredPromptSuggestion(suggestion, latest("run-1", "completed"), [
        run("run-1", 1, "completed"),
      ]),
    ).toBe("Run the tests");
  });

  it("clears it once a new turn starts", () => {
    expect(
      offeredPromptSuggestion(suggestion, latest("run-2", "running"), [
        run("run-1", 1, "completed"),
        run("run-2", 2, "running"),
      ]),
    ).toBeNull();
  });

  it("keeps it across a steered run that never started, once the detail has that run", () => {
    const cancelled = latest("run-2", "cancelled", false);
    expect(offeredPromptSuggestion(suggestion, cancelled, [run("run-1", 1, "completed")])).toBe(
      null,
    );
    expect(
      offeredPromptSuggestion(suggestion, cancelled, [
        run("run-1", 1, "completed"),
        run("run-2", 2, "cancelled"),
      ]),
    ).toBe("Run the tests");
  });

  it("offers nothing without a suggestion or for an unfinished run", () => {
    expect(offeredPromptSuggestion(null, latest("run-1", "completed"), [])).toBeNull();
    expect(
      offeredPromptSuggestion(suggestion, latest("run-1", "failed"), [run("run-1", 1, "failed")]),
    ).toBeNull();
  });
});

describe("promptSuggestionChipText", () => {
  const idle = { draft: "", attachments: 0, busy: false };

  it("shows only on an empty, idle composer", () => {
    expect(promptSuggestionChipText("Run the tests", idle)).toBe("Run the tests");
    expect(promptSuggestionChipText("Run the tests", { ...idle, draft: "R" })).toBeNull();
    expect(promptSuggestionChipText("Run the tests", { ...idle, attachments: 1 })).toBeNull();
    expect(promptSuggestionChipText("Run the tests", { ...idle, busy: true })).toBeNull();
    expect(promptSuggestionChipText(null, idle)).toBeNull();
  });
});

describe("acceptedPromptSuggestion", () => {
  it("fills the empty composer with the caret at the end", () => {
    expect(acceptedPromptSuggestion("Run the tests", "")).toEqual({
      text: "Run the tests",
      selection: { start: 13, end: 13 },
    });
  });

  it("never prepends to a draft typed before a late accept", () => {
    expect(acceptedPromptSuggestion("Run the tests", "x")).toBeNull();
    expect(acceptedPromptSuggestion(null, "")).toBeNull();
  });
});
