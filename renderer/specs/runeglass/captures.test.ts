// Runs the real matcher over recorded readings of other captures. They are third-party images, so
// they are not stored here: set RUNEGLASS_CAPTURES to a folder of files from read_image.py --out.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { GEM_NS_NAMES, init, ITEM_NS_NAMES } from "@/assets/data";
import { createCatalog, type Catalog } from "@/web/runeglass/match";
import { findPanel, isClear, readRows } from "@/web/runeglass/panel";
import { rowAt } from "@/web/runeglass/row";

const root = process.env.RUNEGLASS_CAPTURES;

describe.runIf(root)("recorded captures", () => {
  let catalog: Catalog;
  beforeAll(async () => {
    setupTests();
    await init("en");
    catalog = createCatalog({ items: ITEM_NS_NAMES(), gems: GEM_NS_NAMES() });
  });

  it("reads them", () => {
    const report: string[] = [];
    for (const folder of fs.readdirSync(root!)) {
      let clear = 0;
      let total = 0;
      for (const file of fs.readdirSync(path.join(root!, folder))) {
        const capture = JSON.parse(
          fs.readFileSync(path.join(root!, folder, file), "utf8"),
        );
        const rows = readRows(capture.lines, catalog);
        if (!findPanel(capture.lines, catalog, capture)) {
          report.push(`  no panel: ${folder}/${file}`);
        }
        for (const row of rows) {
          total++;
          if (isClear(row)) clear++;
          for (const x of [row.box.x - row.box.h * 8, row.box.x + row.box.w / 2]) {
            const at = { x, y: row.box.y + row.box.h / 2 };
            const pointed = rowAt(capture.lines, catalog, at);
            const same =
              pointed.state === "found" &&
              JSON.stringify(pointed.row.reward) === JSON.stringify(row.reward);
            if (isClear(row) !== same) {
              report.push(
                `  mouse: ${folder}/${file} ${JSON.stringify(row.reward)} => ${JSON.stringify(pointed)}`,
              );
            }
          }
          const text = capture.lines
            .filter((l: { y: number }) => Math.abs(l.y - row.box.y) < 6)
            .map((l: { text: string }) => l.text)
            .join(" + ");
          report.push(
            `  ${isClear(row) ? "ok" : "??"} ${text} => ${JSON.stringify(row.reward)}`,
          );
        }
      }
      report.push(`${folder}: ${clear}/${total} rows clear`);
    }
    fs.writeFileSync(path.join(root!, "..", "report.txt"), report.join("\n"));
    expect(report.length).toBeGreaterThan(0);
  });
});
