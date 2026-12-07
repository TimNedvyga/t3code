import { SYSTEM_LANGUAGE } from "@t3tools/client-runtime/locales";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { ClientSettings } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { AtomRegistry } from "effect/reactivity";
import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";

import { SUPPORTED_LOCALES } from "../../i18n/locales";
import { subscribeAppActive } from "../../lib/appState";
import { whenProtectedDataAvailable } from "../../lib/protectedData";
import type { Preferences } from "../../persistence/mobile-preferences";
import { appAtomRegistry } from "../../state/atom-registry";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { mobileProjectGroupingModePatch } from "../../state/project-grouping.logic";
import { decodeMacSettings, macSyncAtom } from "./macSettings";

// Tim's build only (tim.config.ts): T3Pad's door serves the Mac's client settings, one way.
const url = Constants.expoConfig?.extra?.macSettingsUrl as string | undefined;
export const hasMacSettings = url !== undefined;

const Payload = Schema.Record(Schema.String, Schema.Unknown);
const StoredCopy = Schema.fromJsonString(
  Schema.Struct({ syncedAt: Schema.Number, settings: Payload }),
);
const decodePayload = Schema.decodeUnknownSync(Payload);
const decodeCopy = Schema.decodeOption(StoredCopy);
const copyFile = () => new File(Paths.document, "mac-client-settings.json");

/** Mobile preferences that mean exactly what a Mac client setting means. */
export function macPreferences(settings: Partial<ClientSettings>): Partial<Preferences> {
  const { language, followUpBehavior, toolCallVisibility, mathRenderingEnabled } = settings;
  const { sidebarWorkingShelfEnabled, sidebarProjectGroupingMode } = settings;
  return {
    ...(language === SYSTEM_LANGUAGE || (language && SUPPORTED_LOCALES.includes(language))
      ? { language }
      : {}),
    ...(followUpBehavior ? { followUpBehavior } : {}),
    ...(toolCallVisibility ? { toolCallVisibility } : {}),
    ...(mathRenderingEnabled === undefined ? {} : { mathRenderingEnabled }),
    ...(sidebarWorkingShelfEnabled === undefined
      ? {}
      : { workingShelfEnabled: sidebarWorkingShelfEnabled }),
    ...(sidebarProjectGroupingMode
      ? mobileProjectGroupingModePatch(sidebarProjectGroupingMode)
      : {}),
  };
}

async function applyPreferences(settings: Partial<ClientSettings>) {
  const current = await Effect.runPromise(
    AtomRegistry.getResult(appAtomRegistry, mobilePreferencesAtom).pipe(
      Effect.orElseSucceed((): Preferences => ({})),
    ),
  );
  const changed = Object.fromEntries(
    Object.entries(macPreferences(settings)).filter(
      ([key, value]) => current[key as keyof Preferences] !== value,
    ),
  );
  if (Object.keys(changed).length > 0)
    await runAtomCommand(appAtomRegistry, saveMobilePreferences, changed);
}

async function loadCopy() {
  await whenProtectedDataAvailable();
  let text: string;
  try {
    text = copyFile().textSync();
  } catch {
    return;
  }
  const copy = Option.getOrNull(decodeCopy(text));
  if (copy)
    appAtomRegistry.update(macSyncAtom, (sync) =>
      sync.syncedAt === null
        ? { ...sync, settings: decodeMacSettings(copy.settings), syncedAt: copy.syncedAt }
        : sync,
    );
}

let syncing = false;

/** No answer within 3 s keeps the last copy. */
async function syncMacSettings(from: string) {
  if (syncing) return;
  syncing = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  let payload: Record<string, unknown>;
  try {
    const response = await fetch(from, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    payload = decodePayload(await response.json());
  } catch {
    appAtomRegistry.update(macSyncAtom, (sync) => ({ ...sync, reached: false }));
    return;
  } finally {
    clearTimeout(timeout);
    syncing = false;
  }
  const syncedAt = Date.now();
  const settings = decodeMacSettings(payload);
  appAtomRegistry.set(macSyncAtom, { settings, syncedAt, reached: true });
  try {
    copyFile().writeSync(JSON.stringify({ syncedAt, settings: payload }));
  } catch {
    // This launch still uses the copy in memory; the next sync writes again.
  }
  await applyPreferences(settings);
}

/** At launch and on each return to the foreground. */
export function installMacSettingsSync(): () => void {
  if (!url) return () => {};
  const sync = () => void syncMacSettings(url);
  void loadCopy().then(sync);
  return subscribeAppActive(sync);
}
