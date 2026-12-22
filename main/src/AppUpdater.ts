import type { UpdateInfo } from "../../ipc/types";

/**
 * This app never updates itself. EE2's updater would look at EE2's releases and replace the app
 * with the official one, so it was removed. The class stays because the server reports its state.
 */
export class AppUpdater {
  readonly info: UpdateInfo = { state: "initial" };
}
