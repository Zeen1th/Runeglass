import fs from "fs/promises";
import path from "path";
import { app } from "electron";
import type { ServerEvents } from "../server";
import type { Logger } from "../RemoteLogger";

/** Keeps the last good prices on disk, for starting up and for when a price site is down. */
export class MarketStore {
  private file = path.join(app.getPath("userData"), "apt-data", "market.json");

  constructor(server: ServerEvents, logger: Logger) {
    server.onEventAnyClient("CLIENT->MAIN::panel-market-load", async () => {
      const contents = await fs.readFile(this.file, "utf8").catch(() => null);
      server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::panel-market",
        payload: { contents },
      });
    });
    server.onEventAnyClient(
      "CLIENT->MAIN::panel-market-save",
      async ({ contents }) => {
        try {
          await fs.mkdir(path.dirname(this.file), { recursive: true });
          // Written aside first, so closing the app mid-write cannot leave half a file.
          await fs.writeFile(`${this.file}.new`, contents);
          await fs.rename(`${this.file}.new`, this.file);
        } catch (e) {
          logger.write(`error [MarketStore] ${(e as Error).message}`);
        }
      },
    );
  }
}
