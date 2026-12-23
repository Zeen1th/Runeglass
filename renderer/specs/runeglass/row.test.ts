import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCatalog } from "@/web/runeglass/match";
import { createRowCheck, readLevel, rowAt } from "@/web/runeglass/row";
import type { OcrLine } from "@/web/runeglass/types";
import panel from "./fixtures/gem-panel.json";

const catalog = createCatalog({
  items: ["Orb of Annulment", "Chaos Orb", "Exalted Orb"],
  gems: [
    "Conductive Runes",
    "Concussive Runes",
    "Repulsion",
    "Frostflame Nova",
    "Fragments Of The Past",
    "Eternal March",
    "Detonate Living",
  ],
});
const lines: OcrLine[] = panel.lines;
const at = (x: number, y: number, from = lines) => rowAt(from, catalog, { x, y });
const without = (text: string) => lines.filter((l) => !l.text.includes(text));

describe("rowAt", () => {
  // Heights are the middles of the rows in the player's own picture.
  it.each([
    [162, "Conductive Runes", 20],
    [212, "Repulsion", 20],
    [262, "Frostflame Nova", 20],
    [313, "Fragments Of The Past", 20],
    [363, "Eternal March", 20],
    [413, "Detonate Living", 20],
    [464, "Verisium Pile", undefined],
    [515, "Concussive Runes", undefined],
    [565, "Conductive Runes", undefined],
  ])("finds the row at height %i", (y, name, level) => {
    for (const x of [35, 120, 300, 520]) {
      for (const offset of [-17, 0, 17]) {
        expect(at(x, y + offset)).toMatchObject({
          state: "found",
          sure: true,
          row: { reward: { kind: "unpriced", name }, level },
        });
      }
    }
  });

  it("takes the runes above a reward as part of its row", () => {
    const reward = { kind: "item", name: "Orb of Annulment", quantity: 1 };
    expect(at(450, 115)).toMatchObject({ sure: true, row: { reward } });
    expect(at(160, 75)).toMatchObject({ sure: false, row: { reward } });
  });

  it("does not take a row that could not be read for its neighbour", () => {
    const garbled = lines.map((l) =>
      l.text.includes("Repulsion") && l.y < 300 ? { ...l, text: "Skxqj zzwv" } : l,
    );
    expect(at(300, 212, garbled)).toEqual({ state: "unreadable" });
    // Missing altogether, the row below is only a guess.
    expect(at(300, 212, without("Repulsion"))).not.toMatchObject({ sure: true });
  });

  it("works when the game's description hides the other rows", () => {
    const alone = lines.filter((l) => l.text.includes("Frostflame"));
    expect(at(300, 262, alone)).toMatchObject({
      sure: true,
      row: { reward: { name: "Frostflame Nova" }, level: 20 },
    });
  });

  it("finds nothing away from the panel", () => {
    expect(at(900, 262)).toEqual({ state: "none" });
    expect(at(300, 900)).toEqual({ state: "none" });
    expect(at(300, 262, [])).toEqual({ state: "none" });
  });

  it("does not guess a number it cannot read", () => {
    const change = (from: string, to: string) =>
      lines.map((l) => ({ ...l, text: l.text.replace(from, to) }));
    expect(at(300, 262, change("Level 20: Fr", "Level Z0: Fr"))).toEqual({
      state: "unreadable",
    });
    expect(at(450, 115, change("lx Orb", "?x Orb"))).toEqual({
      state: "unreadable",
    });
  });
});

it("reads gem levels", () => {
  expect(readLevel("Skill Level 20: Repulsion")).toBe(20);
  expect(readLevel("Skill Level I9: Repulsion")).toBe(19);
  expect(readLevel("Skill 20: Eternal March")).toBe(20);
  expect(readLevel("Skill Level : Repulsion")).toBeNull();
  expect(readLevel("Skill Level 90: Repulsion")).toBeNull();
  expect(readLevel("Support: Concussive Runes")).toBeUndefined();
  expect(readLevel("3x Chaos Orb")).toBeUndefined();
});

describe("createRowCheck", () => {
  const reread = vi.fn();
  const found = vi.fn();
  const failed = vi.fn();
  const region = { x: 0, y: 0, w: 547, h: 653 };
  let check: ReturnType<typeof createRowCheck<string>>;
  beforeEach(() => {
    vi.clearAllMocks();
    check = createRowCheck({ reread, found, failed, catalog: () => catalog });
  });
  const start = (y: number, from = lines) => {
    check.start({ lines: from, region, cursor: { x: 300, y } }, "press");
  };
  const lastId = () => reread.mock.lastCall![0] as number;

  it("answers a clear row at once", () => {
    start(262);
    expect(found).toHaveBeenCalledWith(
      expect.objectContaining({ level: 20 }),
      "press",
    );
    expect(reread).not.toHaveBeenCalled();
  });

  it("reads again when in doubt", () => {
    start(212, without("Repulsion"));
    expect(found).not.toHaveBeenCalled();
    expect(reread).toHaveBeenCalledWith(expect.any(Number), region, 3);
    check.onLines({ scanId: lastId(), lines });
    expect(found.mock.lastCall![0]).toMatchObject({
      reward: { name: "Repulsion" },
    });
  });

  it("keeps quiet where there is no reward", () => {
    start(262, []);
    expect(found).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it("says so when a row stays unreadable", () => {
    const garbled = lines.map((l) =>
      l.text.includes("Frostflame") ? { ...l, text: "Skxqj zzwv" } : l,
    );
    start(262, garbled);
    check.onLines({ scanId: lastId(), lines: garbled });
    expect(failed).toHaveBeenCalledWith("unreadable");
  });

  it("ignores answers to an older press", () => {
    start(212, without("Repulsion"));
    const old = lastId();
    check.cancel();
    check.onLines({ scanId: old, lines });
    check.onError({ scanId: old, code: "failed" });
    expect(found).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });
});
