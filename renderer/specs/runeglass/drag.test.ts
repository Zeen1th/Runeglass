import { describe, expect, it } from "vitest";
import { clampToScreen } from "@/web/runeglass/card/drag";

const card = { width: 300, height: 400 };
const screen = { width: 2000, height: 1000 };

describe("clampToScreen", () => {
  it("leaves a card that fits where it is", () => {
    expect(clampToScreen({ x: 500, y: 100 }, card, screen)).toEqual({
      x: 500,
      y: 100,
    });
  });
  it("pulls a card back from every edge", () => {
    expect(clampToScreen({ x: -50, y: -50 }, card, screen)).toEqual({
      x: 8,
      y: 8,
    });
    expect(clampToScreen({ x: 1990, y: 990 }, card, screen)).toEqual({
      x: 1692,
      y: 592,
    });
  });
  it("keeps the head of a card taller than the screen in view", () => {
    expect(
      clampToScreen({ x: 8, y: 300 }, { width: 300, height: 1200 }, screen).y,
    ).toBe(8);
  });
});
