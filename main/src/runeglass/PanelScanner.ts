import path from "path";
import { app, screen } from "electron";
import { uIOhook, UiohookKey } from "uiohook-napi";
import { ReaderError, ReaderProcess } from "./ReaderProcess";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { GameWindow } from "../windowing/GameWindow";
import type { PanelLine } from "../../../ipc/types";
import type { ItemKeyPress } from "../shortcuts/Shortcuts";

const READER = "runeglass-reader.exe";
/** How far around the mouse a row is looked for, as fractions of the window's height. */
const REACH = { x: 0.42, y: 0.16 };

/**
 * Takes one picture of the game window when asked and has its text read. Nothing here sends input
 * to the game, and the picture only ever exists in memory.
 */
export class PanelScanner {
  private reader = new ReaderProcess(
    app.isPackaged
      ? path.join(process.resourcesPath, READER)
      : path.join(app.getAppPath(), "../reader/target/release", READER),
  );

  private watching = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private poeWindow: GameWindow,
  ) {
    if (process.platform !== "win32") return;
    this.reader.warmUp();
    app.on("will-quit", () => {
      this.reader.dispose();
    });

    server.onEventAnyClient("CLIENT->MAIN::panel-capture", ({ scanId }) => {
      this.answer(scanId, async () => {
        const { width, height } = this.poeWindow.bounds;
        const data = this.poeWindow.screenshot();
        const lines = await this.reader.read({ width, height, data }, 1);
        return { width, height, lines };
      });
    });
    server.onEventAnyClient(
      "CLIENT->MAIN::panel-reread",
      ({ scanId, rect, scale }) => {
        this.answer(scanId, async () => {
          const { width, height } = this.poeWindow.bounds;
          const lines = await this.reader.reread(rect, scale);
          return { width, height, lines };
        });
      },
    );
    server.onEventAnyClient("CLIENT->MAIN::panel-watch", ({ active }) => {
      this.watching = active;
    });

    // Labels no longer match the rows once the player clicks, scrolls or closes the panel.
    uIOhook.on("mousedown", this.dismiss);
    uIOhook.on("wheel", this.dismiss);
    uIOhook.on("keydown", (e) => {
      if (e.keycode === UiohookKey.Escape) this.dismiss();
    });
    poeWindow.on("active-change", (isActive) => {
      if (!isActive) this.dismiss();
    });
  }

  /** Reads what is around the mouse, for a price check on something that is not an item. */
  async readRow({ position, focusOverlay, isLatest }: ItemKeyPress) {
    if (process.platform !== "win32" || !this.poeWindow.isActive) return;
    try {
      const { x, y, width, height } = this.poeWindow.bounds;
      const mouse = screen.dipToScreenPoint(position);
      const cursor = { x: mouse.x - x, y: mouse.y - y };
      const inside = (value: number, size: number) =>
        Math.round(Math.max(0, Math.min(value, size)));
      const left = inside(cursor.x - height * REACH.x, width);
      const top = inside(cursor.y - height * REACH.y, height);
      const region = {
        x: left,
        y: top,
        w: inside(cursor.x + height * REACH.x, width) - left,
        h: inside(cursor.y + height * REACH.y, height) - top,
      };
      if (region.w < 1 || region.h < 1) return;
      const data = this.poeWindow.screenshot();
      const lines = await this.reader.read({ width, height, data }, 2, region);
      if (!isLatest()) return;
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::row-lines",
        payload: { width, height, region, lines, cursor, position, focusOverlay },
      });
    } catch (e) {
      this.logger.write(`error [PanelScanner] ${(e as Error).message}`);
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::row-error",
        payload: { code: e instanceof ReaderError ? e.code : "failed" },
      });
    }
  }

  private dismiss = () => {
    if (!this.watching) return;
    this.watching = false;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::panel-dismiss",
      payload: undefined,
    });
  };

  private async answer(
    scanId: number,
    read: () => Promise<{ width: number; height: number; lines: PanelLine[] }>,
  ) {
    try {
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::panel-lines",
        payload: { scanId, ...(await read()) },
      });
    } catch (e) {
      this.logger.write(`error [PanelScanner] ${(e as Error).message}`);
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::panel-error",
        payload: { scanId, code: e instanceof ReaderError ? e.code : "failed" },
      });
    }
  }
}
