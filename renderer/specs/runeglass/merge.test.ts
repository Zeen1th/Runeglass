import { describe, expect, it } from "vitest";
import { mergeRows } from "@/web/runeglass/panel";
import type { PanelRow, Reward } from "@/web/runeglass/types";

const row = (y: number, reward: Reward): PanelRow => ({
  reward,
  box: { x: 0, y, w: 100, h: 20 },
});
const orb = (quantity: number | null, name = "Chaos Orb"): Reward => ({
  kind: "item",
  name,
  quantity,
});
const unknown: Reward = { kind: "unknown", text: "?" };

describe("mergeRows", () => {
  it("takes the clearer reading of each row", () => {
    const merged = mergeRows(
      [row(0, unknown), row(50, orb(null)), row(100, orb(2))],
      [row(1, orb(1)), row(51, orb(3)), row(101, unknown)],
    );
    expect(merged.map((r) => r.reward)).toEqual([orb(1), orb(3), orb(2)]);
  });

  it("trusts neither when two clear readings disagree", () => {
    const [only] = mergeRows([row(0, orb(1))], [row(0, orb(10))]);
    expect(only.reward.kind).toBe("unknown");
  });

  it("adds clear rows the first reading missed, in order", () => {
    const merged = mergeRows(
      [row(100, orb(2))],
      [row(0, orb(1)), row(50, unknown), row(100, orb(2))],
    );
    expect(merged.map((r) => r.box.y)).toEqual([0, 100]);
  });
});
