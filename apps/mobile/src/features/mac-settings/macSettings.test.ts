import * as Effect from "effect/Effect";
import { Atom } from "effect/reactivity";
import { afterEach, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn<typeof fetch>(),
  copy: null as string | null,
  onActive: () => {},
  save: vi.fn(),
}));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { macSettingsUrl: "https://mac.test:3775/" } } },
}));
vi.mock("expo-file-system", () => ({
  Paths: { document: "file:///app/" },
  File: class {
    textSync() {
      if (mocks.copy === null) throw new Error("missing");
      return mocks.copy;
    }
    writeSync(text: string) {
      mocks.copy = text;
    }
  },
}));
vi.mock("../../lib/appState", () => ({
  subscribeAppActive: (listener: () => void) => {
    mocks.onActive = listener;
    return () => {};
  },
}));
vi.mock("../../lib/protectedData", () => ({ whenProtectedDataAvailable: async () => {} }));
vi.mock("../../state/preferences", () => ({
  mobilePreferencesAtom: Atom.make(Effect.succeed({ language: "en", toolCallVisibility: "zen" })),
  saveMobilePreferences: {},
}));
vi.mock("@t3tools/client-runtime/state/runtime", () => ({
  runAtomCommand: (_registry: unknown, _command: unknown, patch: unknown) => mocks.save(patch),
}));
vi.stubGlobal("fetch", mocks.fetch);

import { appAtomRegistry } from "../../state/atom-registry";
import { decodeMacSettings, macSyncAtom } from "./macSettings";
import { installMacSettingsSync, macPreferences } from "./macSettingsSync";

// The Mac's keys as the door serves them; personal text replaced by fixtures.
const MAC = {
  appearanceContrast: 100,
  chatWidth: "comfortable",
  followUpBehavior: "steer",
  language: "en",
  mathRenderingEnabled: false,
  sendShortcut: "enter",
  sidebarProjectGroupingMode: "repository",
  sidebarRowLayout: {},
  sidebarWorkingShelfEnabled: true,
  speechCorrectionWord: "",
  speechCustomWords: [{ term: "Fixture Term", aliases: ["fixture alias"] }],
  speechLanguage: "uk",
  speechPostProcessingPrompt: { mode: "custom", customInstructions: "Fixture instructions." },
  speechRemoveFillerWords: true,
  speechSilenceFiltering: true,
  speechStreaming: true,
  speechTranslateToEnglish: false,
  toolCallVisibility: "showAll",
  voiceShortcutMode: "auto",
};

afterEach(() => {
  vi.useRealTimers();
  mocks.fetch.mockReset();
  mocks.save.mockReset();
});

it("decodes the Mac's copy key by key and maps what mobile has an equivalent for", () => {
  const settings = decodeMacSettings({
    ...MAC,
    speechCustomWords: "not a list",
    toolCallVisibility: "bogus",
    keyFromANewerClient: true,
    constructor: 1,
  });
  const { speechCustomWords: _, toolCallVisibility: __, ...readable } = MAC;
  expect(settings).toEqual(readable);
  expect(macPreferences(settings)).toEqual({
    language: "en",
    followUpBehavior: "steer",
    mathRenderingEnabled: false,
    workingShelfEnabled: true,
    projectGroupingMode: "repository",
    projectGroupingEnabled: true,
  });
  expect(macPreferences({ language: "tlh" })).toEqual({});
});

it("keeps the last copy whenever the Mac does not answer", async () => {
  vi.useFakeTimers({ now: 5_000 });
  mocks.copy = JSON.stringify({ syncedAt: 1_000, settings: { speechLanguage: "en" } });
  mocks.fetch.mockRejectedValueOnce(new TypeError("Network request failed"));
  installMacSettingsSync();
  await vi.runAllTimersAsync();
  expect(appAtomRegistry.get(macSyncAtom)).toEqual({
    settings: { speechLanguage: "en" },
    syncedAt: 1_000,
    reached: false,
  });

  mocks.fetch.mockResolvedValueOnce(Response.json(MAC));
  mocks.onActive();
  await vi.runAllTimersAsync();
  expect(appAtomRegistry.get(macSyncAtom)).toMatchObject({ syncedAt: 5_000, reached: true });
  expect(appAtomRegistry.get(macSyncAtom).settings.speechPostProcessingPrompt).toEqual(
    MAC.speechPostProcessingPrompt,
  );
  expect(JSON.parse(mocks.copy!)).toEqual({ syncedAt: 5_000, settings: MAC });
  // Only what differs from the phone's own preferences is written.
  expect(mocks.save).toHaveBeenCalledWith({
    toolCallVisibility: "showAll",
    followUpBehavior: "steer",
    mathRenderingEnabled: false,
    workingShelfEnabled: true,
    projectGroupingMode: "repository",
    projectGroupingEnabled: true,
  });

  const synced = appAtomRegistry.get(macSyncAtom);
  mocks.fetch.mockImplementationOnce(
    (_url, init) =>
      new Promise((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
      ),
  );
  mocks.onActive();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(appAtomRegistry.get(macSyncAtom)).toEqual({ ...synced, reached: false });
  expect(JSON.parse(mocks.copy!).syncedAt).toBe(5_000);
});
