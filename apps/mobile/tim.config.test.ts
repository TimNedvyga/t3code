import { expect, it } from "vite-plus/test";

import { withTimBuild } from "./tim.config.ts";

it("keeps the relay, Clerk and EAS off whatever the environment sets", () => {
  const config = withTimBuild({
    name: "T3 Code",
    slug: "t3code",
    scheme: "t3code",
    owner: "pingdotgg",
    extra: {
      appVariant: "production",
      relay: { url: "https://relay.example" },
      clerk: { publishableKey: "pk_live", jwtTemplate: "relay" },
      eas: { projectId: "project", observe: { endpointUrl: "https://relay.example/observe" } },
    },
  });
  expect(config).toMatchObject({
    scheme: "t3code",
    extra: {
      appVariant: "production",
      timBuild: true,
      macSettingsUrl: "https://192.168.1.84:3775/",
      relay: { url: null },
      clerk: { publishableKey: null, jwtTemplate: null },
    },
  });
  expect(config.owner).toBeUndefined();
  expect(config.extra?.eas).toBeUndefined();
});

it("adds T3Pad's native layer next to upstream's settings", () => {
  const config = withTimBuild({
    name: "T3 Code",
    slug: "t3code",
    ios: { infoPlist: { UIBackgroundModes: ["audio"] } },
    plugins: ["expo-sharing"],
  });
  // First, so its project mod runs after expo-sharing's and shares its embed phase.
  expect(config.plugins).toEqual(["./plugins/withTimNative.cjs", "expo-sharing"]);
  expect(config.ios?.infoPlist?.UIBackgroundModes).toEqual(["audio", "remote-notification"]);
  expect(config.ios?.entitlements).toMatchObject({
    "com.apple.developer.usernotifications.communication": true,
  });
});
