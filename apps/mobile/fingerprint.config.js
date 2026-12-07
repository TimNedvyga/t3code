// @ts-check
const fs = require("node:fs");
const path = require("node:path");

// Include the major version, which Expo ignores, to prevent OTAs reaching older store binaries.
const appConfig = fs.readFileSync(path.join(__dirname, "app.config.ts"), "utf8");
const version =
  process.env.T3CODE_MOBILE_VERSION ??
  appConfig.match(/^ {2}version: repoEnv\.T3CODE_MOBILE_VERSION \?\? "([^"]+)"/m)?.[1];
const majorVersion = version?.match(/^(\d+)\./)?.[1];
if (!majorVersion) {
  throw new Error("fingerprint.config.js could not read the app version from app.config.ts");
}

// Tim's build: withTimNative references these files from the Xcode project, so a new one needs a prebuild.
// Only the env switch counts here (ship-mobile.sh sets it), not `.env.local`.
const timNativeFiles =
  process.env.T3CODE_TIM_BUILD === "1"
    ? fs
        .readdirSync(path.join(__dirname, "tim-native"), { recursive: true, encoding: "utf8" })
        .filter((file) => !path.basename(file).startsWith("."))
        .sort()
    : null;

module.exports = {
  nativeModuleSourceType: "files",
  extraSources: [
    { type: "contents", id: "appMajorVersion", contents: majorVersion },
    // Expo skips symlinks when hashing local modules.
    {
      type: "file",
      filePath: "../../native/apple-speech/AppleSpeechEngine.swift",
      reasons: ["appleSpeech"],
    },
    ...(timNativeFiles
      ? [{ type: "contents", id: "timNativeFiles", contents: timNativeFiles.join("\n") }]
      : []),
  ],
};
