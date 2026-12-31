import { app } from "electron";
import { ReaderError, ReaderProcess } from "./ReaderProcess";
import { readerPath } from "./readerPath";
import type { Logger } from "../RemoteLogger";
import type { ServerEvents } from "../server";
import type { GameWindow } from "../windowing/GameWindow";
import type { RitualFavours, RitualPicture } from "../../../ipc/types";

const LOOK_EVERY = 1000;
/** A tooltip can cover the title for a moment, so a closed window is looked for twice. */
const LOOK_AGAIN = 250;
/** Share of the time that may go into looking, on slow computers. */
const EFFORT = 0.1;
const GIVE_UP_AFTER = 5;

export function packPictures(pictures: RitualPicture[]): Uint8Array {
  return Buffer.concat(
    pictures.flatMap(({ w, h, watched, family, rgba }) => {
      const head = Buffer.alloc(16);
      [w, h, watched ? 1 : 0, family].forEach((v, i) => {
        head.writeUInt32LE(v, i * 4);
      });
      return [head, Buffer.from(rgba, "base64")];
    }),
  );
}

/**
 * Looks at the game about once a second while it is played, for chosen items in the window of
 * ritual rewards. Pictures of the game only ever exist in memory and nothing is sent to the game.
 */
export class RitualWatch {
  /** Its own program, so that reading prices on a key press never has to wait. */
  private reader = new ReaderProcess(readerPath());
  private list?: { id: number; count: number; data: Uint8Array };
  private loadedInto = 0;
  private timer?: NodeJS.Timeout;
  private shown?: string;
  private failures = 0;
  private closing = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private poeWindow: GameWindow,
  ) {
    if (process.platform !== "win32") return;
    app.on("will-quit", () => {
      this.reader.dispose();
    });
    server.onEventAnyClient(
      "CLIENT->MAIN::ritual-watch",
      ({ listId, pictures }) => {
        this.list = pictures.some((picture) => picture.watched)
          ? {
              id: listId,
              count: pictures.length,
              data: packPictures(pictures),
            }
          : undefined;
        this.loadedInto = 0;
        this.failures = 0;
        this.shown = undefined;
        if (!this.list) this.reader.dispose();
        this.next(0);
      },
    );
    poeWindow.on("active-change", (isActive) => {
      if (!isActive) this.tell(null);
      this.next(LOOK_AGAIN);
    });
  }

  private next(delay: number) {
    clearTimeout(this.timer);
    if (!this.list || !this.poeWindow.isActive) return;
    this.timer = setTimeout(() => {
      this.look();
    }, delay);
  }

  private async look() {
    const { list } = this;
    if (!list) return;
    const started = performance.now();
    let wait = LOOK_EVERY;
    try {
      if (this.loadedInto !== this.reader.starts || !this.loadedInto) {
        await this.reader.usePictures(list.count, list.data);
        if (list !== this.list) return;
        this.loadedInto = this.reader.starts;
      }
      const { width, height } = this.poeWindow.bounds;
      const data = this.poeWindow.screenshot();
      const favours = await this.reader.look({ width, height, data });
      // The list or the active window may have changed in the meantime.
      if (list !== this.list || !this.poeWindow.isActive) return;
      this.failures = 0;
      if (this.loadedInto !== this.reader.starts) {
        // The program was started afresh for this look and does not know the pictures yet.
        this.next(0);
        return;
      }
      if (!favours && this.shown && !this.closing) {
        this.closing = true;
        wait = LOOK_AGAIN;
      } else {
        this.closing = false;
        this.tell(favours);
        wait = Math.max(wait, (performance.now() - started) / EFFORT);
      }
    } catch (e) {
      if (list !== this.list) return;
      this.logger.write(`error [RitualWatch] ${(e as Error).message}`);
      this.failures += 1;
      const code = e instanceof ReaderError ? e.code : "failed";
      if (code === "missing" || this.failures >= GIVE_UP_AFTER) {
        this.list = undefined;
        this.tell(null);
        this.server.sendEventTo("broadcast", {
          name: "MAIN->CLIENT::ritual-stopped",
          payload: { code },
        });
      }
    }
    this.next(wait);
  }

  private tell(favours: RitualFavours | null) {
    const shown = favours
      ? JSON.stringify([
          Math.round(favours.x),
          Math.round(favours.y),
          favours.finds.map(({ item, column, row, sure }) => [
            item,
            column,
            row,
            sure,
          ]),
        ])
      : undefined;
    if (shown === this.shown) return;
    this.shown = shown;
    const { width, height } = this.poeWindow.bounds;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::ritual-seen",
      payload: { listId: this.list?.id ?? 0, width, height, favours },
    });
  }
}
