import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { importSettings } from "../../../main/src/runeglass/importSettings";

let own: string;
let ee2: string;
beforeEach(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "runeglass-"));
  own = path.join(dir, "own", "config.json");
  ee2 = path.join(dir, "ee2.json");
});

describe("importSettings", () => {
  it("copies EE2's settings and leaves the original as it was", async () => {
    fs.writeFileSync(ee2, '{"configVersion":37}');
    expect(await importSettings(own, ee2)).toBe(true);
    expect(fs.readFileSync(own, "utf8")).toBe('{"configVersion":37}');
    expect(fs.readFileSync(ee2, "utf8")).toBe('{"configVersion":37}');
  });

  it("never replaces settings that exist", async () => {
    fs.writeFileSync(ee2, '{"a":1}');
    fs.mkdirSync(path.dirname(own));
    fs.writeFileSync(own, '{"mine":1}');
    expect(await importSettings(own, ee2)).toBe(false);
    expect(fs.readFileSync(own, "utf8")).toBe('{"mine":1}');
  });

  it("ignores missing or broken EE2 settings", async () => {
    expect(await importSettings(own, ee2)).toBe(false);
    fs.writeFileSync(ee2, "{broken");
    expect(await importSettings(own, ee2)).toBe(false);
    expect(fs.existsSync(own)).toBe(false);
  });
});
