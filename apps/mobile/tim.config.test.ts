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
