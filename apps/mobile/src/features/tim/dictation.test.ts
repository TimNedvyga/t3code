import type { NavigationState, PartialState } from "@react-navigation/native";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const fixture = vi.hoisted(() => ({
  asks: [] as string[],
  onAsk: null as (() => void) | null,
  onState: null as ((event: { data: { state: unknown } }) => void) | null,
}));

vi.mock("@react-navigation/native", () => ({ useFocusEffect: () => {} }));
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: { timBuild: true } } } }));
vi.mock("expo", () => ({
  requireOptionalNativeModule: () => ({
    takeAsks: async () => fixture.asks.splice(0),
    addListener: (_event: string, listener: () => void) => {
      fixture.onAsk = listener;
      return { remove: () => {} };
    },
  }),
}));
vi.mock("../../lib/rootNavigation", () => ({
  rootNavigationRef: {
    addListener: (_event: string, listener: typeof fixture.onState) => {
      fixture.onState = listener;
      return () => {};
    },
  },
}));

const {
  installTimAsks,
  registerDictationComposer,
  requestDictation,
  settlePendingDictation,
  takeDictateLink,
} = await import("./dictation");

const linked = (name: string, params?: object) =>
  ({ routes: [{ name: "Home" }, { name, params }] }) as PartialState<NavigationState>;
const live = (name: string, params?: object) =>
  ({ index: 0, routes: [{ key: name, name, params }] }) as unknown as NavigationState;

const links: string[] = [];
installTimAsks((href) => links.push(href));

describe("dictation", () => {
  let unregister: (() => void) | null = null;
  beforeEach(() => {
    links.length = 0;
    unregister?.();
    unregister = null;
    settlePendingDictation(live("Home"));
  });

  it("toggles the composer on screen", () => {
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, false);
    requestDictation();
    expect(toggle).toHaveBeenCalledOnce();
    expect(links).toEqual([]);
  });

  it("opens a new task with none on screen, whose composer starts the take", () => {
    requestDictation();
    expect(links).toEqual(["/new?dictate=1"]);
    const state = takeDictateLink(linked("NewTaskProject", { dictate: "1", draftId: "d" }));
    expect(state?.routes[1]?.params).toEqual({ draftId: "d" });
    settlePendingDictation(live("NewTaskProject"));
    settlePendingDictation(live("Thread", { draft: { draftId: "d" } }));
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, true);
    expect(toggle).toHaveBeenCalledOnce();
    unregister();
    unregister = registerDictationComposer(toggle, true);
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("drops a pending take when the new task is left", () => {
    requestDictation();
    takeDictateLink(linked("NewTaskProject", { dictate: "1" }));
    fixture.onState?.({ data: { state: live("Thread", { threadId: "t" }) } });
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, true);
    expect(toggle).not.toHaveBeenCalled();
  });

  it("keeps a pending take from a thread opened over the new task", () => {
    requestDictation();
    takeDictateLink(linked("NewTaskProject", { dictate: "1" }));
    // A notification tap: the thread's focus effect runs before the container's state event.
    const thread = vi.fn();
    unregister = registerDictationComposer(thread, false);
    fixture.onState?.({ data: { state: live("Thread", { threadId: "t" }) } });
    unregister();
    const draft = vi.fn();
    unregister = registerDictationComposer(draft, true);
    expect(thread).not.toHaveBeenCalled();
    expect(draft).not.toHaveBeenCalled();
  });

  it("starts no take from a link it did not open", () => {
    const state = takeDictateLink(linked("NewTaskProject", { dictate: "1" }));
    expect(state?.routes[1]?.params).toEqual({});
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, true);
    expect(toggle).not.toHaveBeenCalled();
  });

  it("leaves other links alone", () => {
    const state = linked("NewTaskProject", { prompt: "x" });
    expect(takeDictateLink(state)).toBe(state);
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, true);
    expect(toggle).not.toHaveBeenCalled();
  });

  it("follows the native asks", async () => {
    const toggle = vi.fn();
    unregister = registerDictationComposer(toggle, false);
    fixture.asks.push("new", "dictate", "other");
    fixture.onAsk?.();
    await vi.waitFor(() => expect(toggle).toHaveBeenCalledOnce());
    expect(links).toEqual(["/new"]);
  });
});
