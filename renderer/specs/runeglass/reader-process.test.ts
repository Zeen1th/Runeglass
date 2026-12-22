import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ReaderProcess } from "../../../main/src/runeglass/ReaderProcess";

const exe = path.resolve(
  __dirname,
  "../../../reader/target/release/runeglass-reader.exe",
);
const blank = (width: number, height: number) => ({
  width,
  height,
  data: new Uint8Array(width * height * 4),
});
let reader: ReaderProcess;
afterEach(() => reader.dispose());

describe("ReaderProcess", () => {
  it("says when the program is missing", async () => {
    reader = new ReaderProcess("C:/no/such/reader.exe");
    await expect(reader.read(blank(4, 4), 1)).rejects.toMatchObject({ code: "missing" });
  });

  it("gives up on a program that never answers, then can be used again", async () => {
    reader = new ReaderProcess(process.execPath, 150);
    await expect(reader.read(blank(4, 4), 1)).rejects.toMatchObject({ code: "timeout" });
    await expect(reader.read(blank(4, 4), 1)).rejects.toMatchObject({ code: "timeout" });
  });

  it("refuses a frame of the wrong size", async () => {
    reader = new ReaderProcess(exe);
    await expect(
      reader.read({ width: 9, height: 9, data: new Uint8Array(4) }, 1),
    ).rejects.toMatchObject({ code: "failed" });
  });

  describe.runIf(fs.existsSync(exe))("with the real reader", () => {
    it("reads frames, re-reads regions and survives a bad region", async () => {
      reader = new ReaderProcess(exe);
      await expect(reader.read(blank(200, 100), 1)).resolves.toEqual([]);
      await expect(
        reader.reread({ x: 0, y: 0, w: 100, h: 50 }, 2),
      ).resolves.toEqual([]);
      await expect(
        reader.reread({ x: 150, y: 0, w: 100, h: 50 }, 2),
      ).rejects.toMatchObject({ code: "failed" });
      await expect(reader.read(blank(200, 100), 1)).resolves.toEqual([]);
    });

    it("answers overlapping requests one after the other", async () => {
      reader = new ReaderProcess(exe);
      await expect(
        Promise.all([
          reader.read(blank(200, 100), 1),
          reader.read(blank(20, 10), 1),
          reader.reread({ x: 0, y: 0, w: 20, h: 10 }, 2),
        ]),
      ).resolves.toEqual([[], [], []]);
    });
  });
});
