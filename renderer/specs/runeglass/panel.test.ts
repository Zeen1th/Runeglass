import { describe, expect, it } from "vitest";
import userPanel from "./fixtures/user-panel.json";
import { createCatalog } from "@/web/runeglass/match";
import { findPanel, readRows } from "@/web/runeglass/panel";

const catalog = createCatalog({
  items: [
    "The Greatwolf's Rune of Willpower",
    "The Greatwolf's Rune of Claws",
    "Chaos Orb",
    "Divine Orb",
    "Regal Orb",
  ],
  gems: [],
});
const line = (text: string, right: number, y: number, w = 200) => ({
  text,
  x: right - w,
  y,
  w,
  h: 20,
});
const size = { width: 2560, height: 1440 };

describe("findPanel", () => {
  it("covers every reward in the player's screenshot", () => {
    const rect = findPanel(userPanel.lines, catalog, userPanel)!;
    for (const l of userPanel.lines.slice(1)) {
      expect(l.y).toBeGreaterThanOrEqual(rect.y);
      expect(l.y + l.h).toBeLessThanOrEqual(rect.y + rect.h);
      expect(l.x + l.w).toBeLessThanOrEqual(rect.x + rect.w);
    }
    expect(rect.x + rect.w).toBeLessThanOrEqual(userPanel.width);
    expect(rect.y).toBeGreaterThanOrEqual(0);
  });

  it("ignores a single reward, scattered rewards and an empty screen", () => {
    expect(findPanel([], catalog, size)).toBeNull();
    expect(findPanel([line("3x Chaos Orb", 900, 100)], catalog, size)).toBeNull();
    const scattered = [
      line("3x Chaos Orb", 900, 100),
      line("2x Divine Orb", 1100, 150),
      line("1x Regal Orb", 700, 200),
    ];
    expect(findPanel(scattered, catalog, size)).toBeNull();
  });

  it("ignores aligned rewards that are far apart or share a row", () => {
    expect(
      findPanel(
        [line("3x Chaos Orb", 900, 100), line("2x Divine Orb", 900, 1200)],
        catalog,
        size,
      ),
    ).toBeNull();
  });

  it("does not need an item base or chat to look like rewards", () => {
    expect(
      findPanel(
        [line("Chaos Orb", 900, 100), line("Divine Orb", 900, 150)],
        catalog,
        size,
      ),
    ).toBeNull();
  });
});

describe("readRows", () => {
  it("returns the eight rewards in order, without the title", () => {
    const rows = readRows(userPanel.lines, catalog);
    expect(rows.map((r) => r.reward)).toEqual([
      { kind: "item", name: "The Greatwolf's Rune of Willpower", quantity: 1 },
      { kind: "item", name: "The Greatwolf's Rune of Claws", quantity: 1 },
      ...["Sword", "Two Hand Mace", "Talisman", "Spear", "Quarterstaff", "One Hand Mace"].map(
        (group) => ({ kind: "unique", group }),
      ),
    ]);
  });

  it("keeps an unreadable row in its place", () => {
    const rows = readRows(
      [
        line("3x Chaos Orb", 900, 100),
        line("2x Dxvxne Qxb", 900, 150),
        line("1x Regal Orb", 900, 200),
      ],
      catalog,
    );
    expect(rows.map((r) => r.reward.kind)).toEqual(["item", "unknown", "item"]);
  });

  it("joins a row that was read in two pieces", () => {
    const rows = readRows(
      [
        line("3x", 740, 100, 30),
        line("Chaos Orb", 900, 101, 150),
        line("1x Regal Orb", 900, 150),
      ],
      catalog,
    );
    expect(rows[0].reward).toEqual({ kind: "item", name: "Chaos Orb", quantity: 3 });
  });
});
