import {
  ClientSettingsSchema,
  DEFAULT_CLIENT_SETTINGS,
  type ClientSettings,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Atom } from "effect/reactivity";

import { appAtomRegistry } from "../../state/atom-registry";

export type MacSync = {
  readonly settings: Partial<ClientSettings>;
  /** When the copy in use was fetched; null before the first sync. */
  readonly syncedAt: number | null;
  /** The last attempt's outcome; null until one ends. */
  readonly reached: boolean | null;
};
/** The Mac's client settings (Tim's build, macSettingsSync.ts); empty in other builds. */
export const macSyncAtom = Atom.make<MacSync>({ settings: {}, syncedAt: null, reached: null }).pipe(
  Atom.keepAlive,
);

const decoders = new Map(
  Object.entries(ClientSettingsSchema.fields as Record<string, Schema.Codec<unknown, unknown>>).map(
    ([key, field]) => [key, Schema.decodeUnknownOption(field)],
  ),
);

/** Each key decodes alone: one the Mac's client writes differently is skipped, not the whole copy. */
export function decodeMacSettings(payload: Record<string, unknown>): Partial<ClientSettings> {
  const settings: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    const decoded = decoders.get(key)?.(value) ?? Option.none();
    if (Option.isSome(decoded)) settings[key] = decoded.value;
  }
  return settings as Partial<ClientSettings>;
}

export const macClientSettings = (): ClientSettings => ({
  ...DEFAULT_CLIENT_SETTINGS,
  ...appAtomRegistry.get(macSyncAtom).settings,
});
