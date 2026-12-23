import type { App } from "electron";

const NAME = "Runeglass";

/**
 * Keeps Windows' list of startup apps in step with the setting. The setting arrives with every
 * change to any other one, so nothing is written unless it is new.
 */
export class StartupEntry {
  private wanted: boolean | null = null;

  constructor(
    private app: Pick<App, "getLoginItemSettings" | "setLoginItemSettings">,
    // The portable version runs from a temporary folder, so its own file has to be started.
    private exe = process.env.PORTABLE_EXECUTABLE_FILE ?? process.execPath,
  ) {}

  update(wanted: boolean) {
    if (wanted === this.wanted) return;
    const first = this.wanted === null;
    this.wanted = wanted;
    // Writing it again would also undo switching it off in Task Manager.
    if (first && wanted && this.isListed()) return;
    this.app.setLoginItemSettings({
      openAtLogin: wanted,
      name: NAME,
      path: this.command,
      args: [],
    });
  }

  private get command() {
    return `"${this.exe}"`;
  }

  /** Windows only lists entries for the very path it is asked about. */
  private isListed() {
    return this.app
      .getLoginItemSettings({ path: this.command, args: [] })
      .launchItems.some((item) => item.name === NAME);
  }
}
