import { describe, expect, it } from "vitest";
import { followLeague, newestLeague } from "@/web/runeglass/league";

const NOW = ["Conquerors", "HC Conquerors", "Standard", "Hardcore"];
const NEXT = ["Next", "HC Next", "Standard", "Hardcore"];
const follow = (ids: string[], current?: string, seen?: string) =>
  followLeague(ids, current, seen).league;

describe("newestLeague", () => {
  it("finds the challenge league wherever it is listed", () => {
    expect(newestLeague(NOW)).toBe("Conquerors");
    expect(newestLeague(["Standard", "Hardcore", "Next"])).toBe("Next");
    expect(newestLeague(NOW, true)).toBe("HC Conquerors");
    expect(newestLeague(["Standard", "Hardcore"])).toBeUndefined();
  });
});

describe("followLeague", () => {
  it("starts on the newest league", () => {
    expect(followLeague(NOW, undefined, undefined)).toEqual({
      league: "Conquerors",
      newest: "Conquerors",
    });
    expect(follow(NOW, "Standard")).toBe("Conquerors");
  });
  it("moves on when a new league starts, not to Standard", () => {
    expect(follow(NEXT, "Conquerors", "Conquerors")).toBe("Next");
    expect(follow(NEXT, "Standard", "Conquerors")).toBe("Next");
    expect(follow(["Next", "Conquerors"], "Conquerors", "Conquerors")).toBe(
      "Next",
    );
  });
  it("stays in hardcore", () => {
    expect(follow(NOW, "HC Conquerors")).toBe("HC Conquerors");
    expect(follow(NEXT, "HC Conquerors", "Conquerors")).toBe("HC Next");
  });
  it("keeps a league picked by hand until the next one starts", () => {
    expect(follow(NOW, "Standard", "Conquerors")).toBe("Standard");
  });
  it("never leaves a private league", () => {
    expect(follow(NEXT, "Mine (PL123)", "Conquerors")).toBe("Mine (PL123)");
  });
  it("falls back to a permanent league between leagues", () => {
    const { league, newest } = followLeague(
      ["Standard", "Hardcore"],
      "Conquerors",
      "Conquerors",
    );
    expect([league, newest]).toEqual(["Standard", "Conquerors"]);
  });
});
