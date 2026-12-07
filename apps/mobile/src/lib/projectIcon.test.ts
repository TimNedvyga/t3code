import type { ProjectIconOverride } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { resolveProjectChipIcon } from "./projectIcon";

const project = (title: string, projectIcon?: ProjectIconOverride) => ({
  title,
  workspaceRoot: `/work/${title}`,
  projectIcon,
});

describe("resolveProjectChipIcon", () => {
  const favicon = () => "https://env.example/favicon.png";

  it("prefers a custom icon over the favicon", () => {
    expect(
      resolveProjectChipIcon(
        project("t3code", { kind: "monogram", text: "Q7", color: "violet" }),
        null,
        favicon,
      ),
    ).toEqual({ kind: "monogram", text: "Q7", color: "violet" });
    expect(
      resolveProjectChipIcon(project("t3code", { kind: "emoji", emoji: "🚀" }), null, favicon),
    ).toEqual({ kind: "emoji", emoji: "🚀" });
    expect(
      resolveProjectChipIcon(
        project("lucide proj", { kind: "lucide", name: "rocket", color: "emerald" }),
        null,
        favicon,
      ),
    ).toEqual({ kind: "lucide", name: "rocket", color: "emerald" });
  });

  it("falls back to a monogram only for an unknown Lucide name", () => {
    expect(
      resolveProjectChipIcon(
        project("lucide proj", { kind: "lucide", name: "no-such-icon", color: "emerald" }),
        null,
        () => null,
      ),
    ).toEqual({ kind: "monogram", text: "LP", color: "emerald" });
    expect(
      resolveProjectChipIcon(
        project("sand", { kind: "lucide", name: "home", color: "red" }),
        null,
        () => null,
      ),
    ).toEqual({ kind: "lucide", name: "home", color: "red" });
  });
});
