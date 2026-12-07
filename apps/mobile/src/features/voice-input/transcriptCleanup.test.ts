import { EnvironmentId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { resetVoiceInputGlobalsForTests } from "../../../../../packages/client-runtime/src/voice-input/controller";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn<typeof fetch>(),
  alert: vi.fn(),
  write: vi.fn(),
  scope: true,
  stored: null as string | null,
}));
vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));
vi.mock("expo/fetch", () => ({ fetch: mocks.fetch }));
vi.mock("expo-file-system", () => ({ Paths: { document: "file:///app/" }, File: vi.fn() }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => mocks.stored,
  setItem: mocks.write,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
}));
vi.mock("../../lib/uuid", () => ({ uuidv4: () => "test-grant" }));
vi.mock("../../components/ui/Dialog", () => ({ alert: mocks.alert }));
vi.mock("../../lib/protectedData", () => ({ whenProtectedDataAvailable: async () => {} }));
vi.mock("../../connection/runtime", async () => ({
  connectionAtomRuntime: Atom.runtime((await import("effect/http")).FetchHttpClient.layer),
}));
vi.mock("../../state/presentation", async () => {
  const { DEFAULT_SERVER_SETTINGS } = await import("@t3tools/contracts");
  return {
    environmentPresentations: {
      presentationAtom: Atom.family((_id: string) =>
        Atom.make({
          connection: { phase: "connected" },
          serverConfig: {
            environment: { capabilities: { voiceTranscription: true } },
            settings: {
              ...DEFAULT_SERVER_SETTINGS,
              speechProjectCustomWords: [{ term: "Fixture Project Word", aliases: [] }],
            },
          },
        }),
      ),
    },
  };
});
vi.mock("../../state/session", async () => {
  const Option = await import("effect/Option");
  return {
    environmentSession: {
      preparedConnectionValueAtom: Atom.family((environmentId: string) =>
        Atom.make(
          Option.some({
            environmentId,
            httpBaseUrl: `https://${environmentId}.test`,
            httpAuthorization: { _tag: "Bearer", token: "fixture" },
          }),
        ),
      ),
      sessionStateAtom: Atom.family((_id: string) => Atom.make(true)),
    },
    sessionHasScope: () => mocks.scope,
  };
});

import { appAtomRegistry } from "../../state/atom-registry";
import { decodeMacSettings, macSyncAtom } from "../mac-settings/macSettings";
import { createTranscriptCleanup } from "./transcriptCleanup";
import { chooseTranscriptCleanup, voiceTakeOptions } from "./voiceSettings";
import { createVoiceInputTarget, VoiceInputSession } from "./voiceInputSession";

const mac = EnvironmentId.make("mac");

function dictate(draft: { text: string; start: number }, cleanup = createTranscriptCleanup) {
  const phases: string[] = [];
  const commits: string[] = [];
  const session: VoiceInputSession = new VoiceInputSession({
    ...cleanup(() => session),
    recorder: {
      uri: "file:///voice.m4a",
      prepareToRecordAsync: async () => {},
      record: () => {},
      stop: async () => {},
    },
    getTranscriber: () => ({
      prepare: async () => ({ locale: "en-US", transcribe: async () => "um send it" }),
    }),
    requestPermission: async () => ({ granted: true, canAskAgain: true }),
    configureRecording: async () => {},
    releaseRecording: async () => {},
    deleteRecording: () => {},
    sampleRecording: () => null,
    publishAudioLevels: () => {},
    keepAwake: () => () => {},
  });
  session.subscribe(() => phases.push(session.getSnapshot().state.phase));
  const run = async () => {
    await session.start({
      ...createVoiceInputTarget(
        "thread",
        () => draft.text,
        (text) => commits.push(text),
        { start: draft.start, end: draft.start },
      ),
      environmentId: mac,
      projectName: "Fixture Project",
    });
    await session.controller.stop();
    return { phases: [...new Set(phases)], commits };
  };
  return run();
}

beforeEach(() => {
  resetVoiceInputGlobalsForTests();
  mocks.fetch.mockReset();
  mocks.alert.mockReset();
  mocks.scope = true;
  chooseTranscriptCleanup(false);
});

it("leaves the transcript alone until cleanup is turned on", async () => {
  expect(await dictate({ text: "", start: 0 })).toEqual({
    phases: ["preparing", "recording", "transcribing", "idle"],
    commits: ["um send it"],
  });
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("applies the stored choice to the first take after launch", async () => {
  vi.resetModules();
  mocks.stored = "on";
  const { createTranscriptCleanup: coldStart } = await import("./transcriptCleanup");
  mocks.fetch.mockResolvedValueOnce(Response.json({ text: "Send it." }));

  expect((await dictate({ text: "", start: 0 }, coldStart)).commits).toEqual(["Send it."]);
  mocks.stored = null;
});

it("sends the transcript and nearby draft to the draft's environment", async () => {
  chooseTranscriptCleanup(true);
  mocks.fetch.mockResolvedValueOnce(Response.json({ text: "Send it." }));
  const before = "x".repeat(2_000);
  const result = await dictate({ text: `${before} `, start: before.length + 1 });

  expect(result).toEqual({
    phases: ["preparing", "recording", "transcribing", "post-processing", "idle"],
    commits: [`${before} Send it.`],
  });
  const [url, init] = mocks.fetch.mock.lastCall!;
  expect(new URL(String(url)).toString()).toBe("https://mac.test/api/voice/post-process");
  const body = JSON.parse(String(init?.body));
  expect(body.transcript).toBe("um send it");
  expect(body.draft.selection).toEqual({ start: 1_024, end: 1_024 });
  expect(body.draft.text).toHaveLength(1_024);
});

it.each([
  [
    "the server fails",
    () => mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 500 })),
  ],
  ["the session cannot operate the environment", () => (mocks.scope = false)],
])("keeps the raw transcript and alerts when %s", async (_case, arrange) => {
  chooseTranscriptCleanup(true);
  arrange();
  const result = await dictate({ text: "", start: 0 });

  expect(result.commits).toEqual(["um send it"]);
  expect(mocks.alert).toHaveBeenCalledWith(
    "Transcript cleanup failed",
    expect.stringContaining("The original transcript was added."),
  );
});

it("sends the Mac's prompt, both dictionaries and the cue only when cleanup runs", async () => {
  appAtomRegistry.set(macSyncAtom, {
    settings: decodeMacSettings({
      speechLanguage: "uk",
      speechCustomWords: [{ term: "Fixture Term", aliases: ["fixture alias"] }],
      speechPostProcessingPrompt: { mode: "custom", customInstructions: "Fixture instructions." },
      speechCorrectionWord: "fixture cue",
    }),
    syncedAt: 1,
    reached: true,
  });
  const words = [
    { term: "Fixture Project Word", aliases: [] },
    { term: "Fixture Term", aliases: ["fixture alias"] },
  ];
  await dictate({ text: "", start: 0 });
  expect(voiceTakeOptions().transcription).toEqual({
    speechLanguage: "uk",
    speechTranslateToEnglish: false,
    speechCustomWords: words,
    speechHints: ["Fixture Project"],
    speechRemoveFillerWords: true,
    speechSilenceFiltering: true,
  });
  expect(mocks.fetch).not.toHaveBeenCalled();

  chooseTranscriptCleanup(true);
  mocks.fetch.mockResolvedValueOnce(Response.json({ text: "Send it." }));
  await dictate({ text: "", start: 0 });
  expect(voiceTakeOptions().transcription).toMatchObject({
    speechHints: ["fixture cue", "Fixture Project"],
    speechCorrectionWord: "fixture cue",
  });
  expect(JSON.parse(String(mocks.fetch.mock.lastCall![1]?.body)).options).toEqual({
    speechCustomWords: words,
    speechPostProcessingPrompt: { mode: "custom", customInstructions: "Fixture instructions." },
    speechCorrectionWord: "fixture cue",
  });
  appAtomRegistry.set(macSyncAtom, { settings: {}, syncedAt: null, reached: null });
});
