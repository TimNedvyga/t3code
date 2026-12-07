"use strict";

// Tim's build: T3Pad's native layer as app extensions whose sources stay in apps/mobile (referenced, not
// copied, so a Swift edit needs no prebuild; a new file does). Listed first in the plugins: its mod runs after
// expo-sharing's, so both extensions join the share extension's embed phase. See TIM.md.

const fs = require("fs");
const path = require("path");
const { withXcodeProject } = require("expo/config-plugins");

const ROOT = ".."; // apps/mobile, relative to ios/
const EMBED_PHASE = "Embed Foundation Extensions";
// Folders relative to apps/mobile, each one Xcode group; a folder listed by several targets compiles into
// each. A target's Info.plist and entitlements are in tim-native/<name>.
const EXTENSIONS = [
  { name: "T3Notify", suffix: "notify", folders: ["tim-native/T3Notify", "tim-native/Lucide"] },
  {
    name: "T3Widgets",
    suffix: "widgets",
    // Shared: the activity's type and the watcher's address, also compiled into the app by the module's pod.
    folders: ["tim-native/T3Widgets", "tim-native/Lucide", "modules/t3-tim-native/ios/Shared"],
  },
];
// Swift compiled into the app target itself (App Intents must be there).
const APP_FOLDERS = ["tim-native/T3App"];
const FILE_TYPES = {
  ".swift": "sourcecode.swift",
  ".plist": "text.plist.xml",
  ".entitlements": "text.plist.entitlements",
  ".xcassets": "folder.assetcatalog",
  ".ttf": "file",
  ".txt": "text",
};
const NOT_BUNDLED = new Set([".plist", ".entitlements"]);

const quote = (value) => `"${value}"`;

function addObject(project, isa, object, comment) {
  const objects = project.hash.project.objects;
  const uuid = project.generateUuid();
  objects[isa] ??= {};
  objects[isa][uuid] = { isa, ...object };
  objects[isa][`${uuid}_comment`] = comment;
  return uuid;
}

function findGroup(project, name) {
  const groups = project.hash.project.objects.PBXGroup;
  return Object.values(groups).find((group) => group?.name === name || group?.name === quote(name));
}

function addFolder(project, platformRoot, folder) {
  const files = fs
    .readdirSync(path.join(platformRoot, ROOT, folder))
    .filter((file) => !file.startsWith("."))
    .sort()
    .map((file) => {
      const type = FILE_TYPES[path.extname(file)] ?? "file";
      const ref = addObject(
        project,
        "PBXFileReference",
        { lastKnownFileType: type, path: quote(file), sourceTree: quote("<group>") },
        file,
      );
      return { file, ref };
    });
  const name = path.basename(folder);
  const group = addObject(
    project,
    "PBXGroup",
    {
      children: files.map(({ file, ref }) => ({ value: ref, comment: file })),
      name,
      path: quote(`${ROOT}/${folder}`),
      sourceTree: quote("<group>"),
    },
    name,
  );
  const { firstProject } = project.getFirstProject();
  project.getPBXGroupByKey(firstProject.mainGroup).children.push({ value: group, comment: name });
  return files;
}

function addPhase(project, isa, name, files) {
  const phaseFiles = files.map(({ file, ref }) => ({
    value: addObject(
      project,
      "PBXBuildFile",
      { fileRef: ref, fileRef_comment: file },
      `${file} in ${name}`,
    ),
    comment: `${file} in ${name}`,
  }));
  const phase = {
    buildActionMask: 2147483647,
    files: phaseFiles,
    runOnlyForDeploymentPostprocessing: 0,
  };
  return { value: addObject(project, isa, phase, name), comment: name };
}

function embedPhase(project, mainTarget) {
  const phases = project.hash.project.objects.PBXCopyFilesBuildPhase ?? {};
  const existing = mainTarget.buildPhases.find(
    ({ value }) => phases[value]?.name === quote(EMBED_PHASE),
  );
  if (existing) return phases[existing.value];
  const phase = {
    buildActionMask: 2147483647,
    dstPath: quote(""),
    dstSubfolderSpec: 13,
    files: [],
  };
  const uuid = addObject(
    project,
    "PBXCopyFilesBuildPhase",
    { ...phase, name: quote(EMBED_PHASE), runOnlyForDeploymentPostprocessing: 0 },
    EMBED_PHASE,
  );
  mainTarget.buildPhases.push({ value: uuid, comment: EMBED_PHASE });
  return project.hash.project.objects.PBXCopyFilesBuildPhase[uuid];
}

function buildSettings(config, { name, suffix }, configuration) {
  return {
    APPLICATION_EXTENSION_API_ONLY: "YES",
    CODE_SIGN_ENTITLEMENTS: quote(`${ROOT}/tim-native/${name}/${name}.entitlements`),
    CODE_SIGN_STYLE: "Automatic",
    CURRENT_PROJECT_VERSION: quote(config.ios?.buildNumber ?? "1"),
    DEVELOPMENT_TEAM: config.ios.appleTeamId,
    GENERATE_INFOPLIST_FILE: "YES",
    INFOPLIST_FILE: quote(`${ROOT}/tim-native/${name}/Info.plist`),
    INFOPLIST_KEY_CFBundleDisplayName: quote(config.name),
    // T3Pad's extensions target iOS 26; the app's own target stays at upstream's.
    IPHONEOS_DEPLOYMENT_TARGET: "26.0",
    LD_RUNPATH_SEARCH_PATHS: quote(
      "$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks",
    ),
    MARKETING_VERSION: quote(config.version),
    PRODUCT_BUNDLE_IDENTIFIER: `${config.ios.bundleIdentifier}.${suffix}`,
    PRODUCT_NAME: quote("$(TARGET_NAME)"),
    SKIP_INSTALL: "YES",
    SWIFT_VERSION: "6.0",
    TARGETED_DEVICE_FAMILY: quote("1,2"),
    ...(configuration === "Debug"
      ? { SWIFT_ACTIVE_COMPILATION_CONDITIONS: "DEBUG", SWIFT_OPTIMIZATION_LEVEL: quote("-Onone") }
      : { SWIFT_COMPILATION_MODE: "wholemodule" }),
  };
}

function addExtension(config, project, extension, folderFiles) {
  const { name } = extension;
  const files = extension.folders.flatMap((folder) => folderFiles.get(folder));
  const configurations = project.addXCConfigurationList(
    ["Debug", "Release"].map((configuration) => ({
      isa: "XCBuildConfiguration",
      name: configuration,
      buildSettings: buildSettings(config, extension, configuration),
    })),
    "Release",
    `Build configuration list for PBXNativeTarget "${name}"`,
  );
  const product = addObject(
    project,
    "PBXFileReference",
    {
      explicitFileType: quote("wrapper.app-extension"),
      includeInIndex: 0,
      path: quote(`${name}.appex`),
      sourceTree: "BUILT_PRODUCTS_DIR",
    },
    `${name}.appex`,
  );
  findGroup(project, "Products").children.push({ value: product, comment: `${name}.appex` });
  const target = addObject(
    project,
    "PBXNativeTarget",
    {
      buildConfigurationList: configurations.uuid,
      buildPhases: [
        addPhase(
          project,
          "PBXSourcesBuildPhase",
          "Sources",
          files.filter(({ file }) => file.endsWith(".swift")),
        ),
        addPhase(project, "PBXFrameworksBuildPhase", "Frameworks", []),
        addPhase(
          project,
          "PBXResourcesBuildPhase",
          "Resources",
          files.filter(
            ({ file }) => !file.endsWith(".swift") && !NOT_BUNDLED.has(path.extname(file)),
          ),
        ),
      ],
      buildRules: [],
      dependencies: [],
      name: quote(name),
      productName: quote(name),
      productReference: product,
      productType: quote("com.apple.product-type.app-extension"),
    },
    name,
  );
  const { firstProject } = project.getFirstProject();
  firstProject.targets.push({ value: target, comment: name });
  const mainTarget = project.getFirstTarget();
  project.addTargetDependency(mainTarget.uuid, [target]);
  const embedded = addObject(
    project,
    "PBXBuildFile",
    {
      fileRef: product,
      fileRef_comment: `${name}.appex`,
      settings: { ATTRIBUTES: ["RemoveHeadersOnCopy"] },
    },
    `${name}.appex in ${EMBED_PHASE}`,
  );
  embedPhase(project, mainTarget.firstTarget).files.push({
    value: embedded,
    comment: `${name}.appex in ${EMBED_PHASE}`,
  });
}

function addToApp(project, files) {
  const sources = project.hash.project.objects.PBXSourcesBuildPhase;
  const phase = project
    .getFirstTarget()
    .firstTarget.buildPhases.map(({ value }) => sources[value])
    .find(Boolean);
  for (const { file, ref } of files.filter(({ file }) => file.endsWith(".swift"))) {
    const comment = `${file} in Sources`;
    phase.files.push({
      value: addObject(project, "PBXBuildFile", { fileRef: ref, fileRef_comment: file }, comment),
      comment,
    });
  }
}

module.exports = function withTimNative(config) {
  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const folders = [...new Set([...APP_FOLDERS, ...EXTENSIONS.flatMap(({ folders }) => folders)])];
    const folderFiles = new Map(
      folders.map((folder) => [
        folder,
        addFolder(project, cfg.modRequest.platformProjectRoot, folder),
      ]),
    );
    for (const folder of APP_FOLDERS) addToApp(project, folderFiles.get(folder));
    for (const extension of EXTENSIONS) addExtension(cfg, project, extension, folderFiles);
    return cfg;
  });
};
