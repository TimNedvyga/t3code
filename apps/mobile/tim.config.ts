import type { ExpoConfig } from "expo/config";
import { IOSConfig, withEntitlementsPlist } from "expo/config-plugins";

// Tim's fork build (T3CODE_TIM_BUILD=1): own identity and team, no T3 Connect, Clerk or OTA. See TIM.md.
const BUNDLE_ID = "com.respiregames.t3code";
const TEAM_ID = "A2LS3PGF58";
// T3Pad's door serves the Mac's client settings here, minus per-device keys.
const MAC_SETTINGS_URL = "https://192.168.1.84:3775/";

type Plugin = NonNullable<ExpoConfig["plugins"]>[number];
const pluginName = (plugin: Plugin) => (Array.isArray(plugin) ? plugin[0] : plugin);
// The widgets and their Live Activity are fed by the relay.
const DROPPED_PLUGINS = new Set<unknown>(["expo-widgets", "./plugins/withWidgetLogoAsset.cjs"]);

function adjustPlugin(plugin: Plugin): Plugin {
  if (!Array.isArray(plugin)) return plugin;
  const [name, options] = plugin;
  switch (name) {
    case "@clerk/expo":
      return [name, { ...options, appleSignIn: false }];
    case "expo-sharing":
      return [
        name,
        {
          ...options,
          ios: {
            ...options.ios,
            enabled: true,
            extensionBundleIdentifier: `${BUNDLE_ID}.sharing`,
            appGroupId: `group.${BUNDLE_ID}`,
          },
        },
      ];
    default:
      return plugin;
  }
}

export function withTimBuild(config: ExpoConfig): ExpoConfig {
  // Thread links and Clerk use t3.codes domains that do not list this app.
  const { associatedDomains: _, ...ios } = config.ios ?? {};
  // Without an EAS project id, Observe's native side gets no endpoint to send to.
  const { owner: _owner, extra: { eas: _eas, ...extra } = {}, ...rest } = config;
  const timConfig: ExpoConfig = {
    ...rest,
    name: "T3",
    updates: { ...config.updates, enabled: false },
    ios: {
      ...ios,
      bundleIdentifier: BUNDLE_ID,
      appleTeamId: TEAM_ID,
      entitlements: { "keychain-access-groups": [`$(AppIdentifierPrefix)${BUNDLE_ID}`] },
    },
    plugins: (config.plugins ?? [])
      .filter((plugin) => !DROPPED_PLUGINS.has(pluginName(plugin)))
      .map(adjustPlugin),
    extra: {
      ...extra,
      timBuild: true,
      macSettingsUrl: MAC_SETTINGS_URL,
      relay: { url: null },
      clerk: { publishableKey: null, jwtTemplate: null },
    },
  };
  // Registered before the plugins, so these run after them: they see the share extension target
  // (Expo's own team mod runs before it exists) and the plugins' entitlements.
  const withTeam = IOSConfig.DevelopmentTeam.withDevelopmentTeam(timConfig, {
    appleTeamId: TEAM_ID,
  });
  return withEntitlementsPlist(withTeam, (modConfig) => {
    delete modConfig.modResults["aps-environment"];
    delete modConfig.modResults["com.apple.developer.applesignin"];
    return modConfig;
  });
}
