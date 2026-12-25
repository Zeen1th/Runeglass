import { app } from "electron";
import { autoUpdater } from "electron-updater";
import type { UpdateInfo } from "../../ipc/types";
import type { Logger } from "./RemoteLogger";
import type { ServerEvents } from "./server";

const CHECK_EVERY = 16 * 60 * 60 * 1000;

/**
 * Looks for a newer Runeglass on its own releases page (set in electron-builder.yml). It only says
 * so: the download is large and the player is in a game, so it starts when they ask for it.
 */
export class AppUpdater {
  private _info: UpdateInfo = { state: "initial" };
  /** The portable file is not installed, so there is nothing to replace. */
  private readonly canInstall =
    process.platform === "win32" && !process.env.PORTABLE_EXECUTABLE_DIR;

  get info() {
    return this._info;
  }

  private set info(info: UpdateInfo) {
    this._info = info;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::updater-state",
      payload: info,
    });
  }

  constructor(
    private readonly server: ServerEvents,
    logger: Logger,
  ) {
    if (!app.isPackaged) return;
    autoUpdater.logger = null;
    autoUpdater.autoDownload = false;

    this.server.onEventAnyClient("CLIENT->MAIN::user-action", ({ action }) => {
      if (action === "check-for-update") this.check();
      else if (action === "download-update") this.download();
      else if (
        action === "update-and-restart" &&
        this.info.state === "update-downloaded"
      ) {
        autoUpdater.quitAndInstall(true, true);
      }
    });

    autoUpdater.on("update-available", ({ version }) => {
      this.info = {
        state: "update-available",
        version,
        noDownloadReason: this.canInstall ? null : "not-supported",
      };
    });
    autoUpdater.on("update-not-available", () => {
      this.info = { state: "update-not-available", checkedAt: Date.now() };
    });
    autoUpdater.on("download-progress", ({ percent }) => {
      const { info } = this;
      const whole = Math.floor(percent);
      if (info.state === "update-downloading" && info.percent !== whole) {
        this.info = { ...info, percent: whole };
      }
    });
    autoUpdater.on("update-downloaded", ({ version }) => {
      this.info = { state: "update-downloaded", version };
    });
    autoUpdater.on("error", (error) => {
      logger.write(`error [AppUpdater] ${error.message}`);
      this.info = { state: "error", checkedAt: Date.now() };
    });

    this.check();
    setInterval(() => {
      this.check();
    }, CHECK_EVERY);
  }

  private check() {
    const { state } = this.info;
    if (
      state === "checking-for-update" ||
      state === "update-downloading" ||
      state === "update-downloaded"
    ) {
      return;
    }
    this.info = { state: "checking-for-update" };
    autoUpdater.checkForUpdates().catch(() => {
      // reported by the error event
    });
  }

  private download() {
    if (this.info.state !== "update-available" || !this.canInstall) return;
    this.info = {
      state: "update-downloading",
      version: this.info.version,
      percent: 0,
    };
    autoUpdater.downloadUpdate().catch(() => {
      // reported by the error event
    });
  }
}
