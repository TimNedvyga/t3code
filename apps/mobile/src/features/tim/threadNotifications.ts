import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";

import { threadDeepLinkOnScreen } from "../agent-awareness/notificationPayload";

// Tim's build only (tim.config.ts): T3Pad's push watcher tags each alert with its thread id, and the
// fork's native module removes the alerts of the thread on screen, now and on each return to the app.
const native = Constants.expoConfig?.extra?.timBuild
  ? requireOptionalNativeModule<{ setThreadOnScreen(threadId: string | null): void }>("T3TimNative")
  : null;
let threadOnScreen: string | null = null;

/** Called with the workspace pathname on every root navigation state change. */
export function setTimNotificationPathname(pathname: string): void {
  const segment = threadDeepLinkOnScreen(pathname)?.split("/")[3];
  const threadId = segment === undefined ? null : decodeURIComponent(segment);
  if (threadId === threadOnScreen) return;
  threadOnScreen = threadId;
  native?.setThreadOnScreen(threadId);
}
