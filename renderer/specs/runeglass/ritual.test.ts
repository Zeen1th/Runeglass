import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import type { Config } from "@/web/Config";
import { createNews } from "@/web/runeglass/ritual/news";
import {
  DEFAULT_WATCHED,
  findWatchable,
  lookAlikes,
  marketValue,
  searchWatchable,
  SUGGESTED,
} from "@/web/runeglass/ritual/watch-list";
import { ensureRitualAlert, RITUAL_ALERT } from "@/web/runeglass/ritual/widget";
import type { MarketSnapshot } from "@/web/runeglass/types";

describe("items to watch for", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    setupTests();
    await init("en");
  });

  it("know the size and picture of every listed item", () => {
    for (const item of [...DEFAULT_WATCHED, ...SUGGESTED]) {
      expect(findWatchable(item), item.name).toMatchObject({
        icon: expect.stringMatching(/^https:/),
        elsewhere: false,
      });
    }
    expect(findWatchable(DEFAULT_WATCHED[0])).toMatchObject({
      w: 2,
      h: 1,
      kind: "Belt",
    });
  });

  it("are compared with everything of their kind", () => {
    const belts = lookAlikes(findWatchable(DEFAULT_WATCHED[0])!);
    const names = belts.map((item) => item.name);
    expect(names).toContain("Mageblood");
    expect(names).toContain("Heavy Belt");
    expect(names).not.toContain("Headhunter");
    const omens = lookAlikes(findWatchable(DEFAULT_WATCHED[2])!);
    expect(omens.map((item) => item.name)).toContain("Omen of Resurgence");
    expect(omens.every((item) => item.kind === "Omen")).toBe(true);
  });

  it("are found by part of their name", () => {
    const names = (text: string) =>
      searchWatchable(text).map((item) => item.name);
    expect(names("kalandras")).toContain("Kalandra's Touch");
    expect(names("erasure")).toEqual([
      "Omen of Dextral Erasure",
      "Omen of Sinistral Erasure",
    ]);
    expect(names("heavy belt")).toEqual([]);
    expect(names("a")).toEqual([]);
    expect(searchWatchable("temporalis")[0].elsewhere).toBe(true);
  });
});

describe("price of a watched item", () => {
  const market = {
    prices: { "Omen of Chance": 9.7 },
    uniques: [
      { name: "The Vertex", value: 10, corrupted: false },
      { name: "The Vertex", value: 6.8, corrupted: false },
      { name: "The Vertex", value: 2, corrupted: true },
    ],
  } as unknown as MarketSnapshot;

  it("is that of the cheapest one that is not corrupted", () => {
    expect(
      marketValue({ namespace: "UNIQUE", name: "The Vertex" }, market),
    ).toBe(6.8);
    expect(
      marketValue({ namespace: "ITEM", name: "Omen of Chance" }, market),
    ).toBe(9.7);
  });

  it("is left out when it is not known", () => {
    const item = { namespace: "UNIQUE", name: "Headhunter" } as const;
    expect(marketValue(item, market)).toBeUndefined();
    expect(marketValue(item, null)).toBeUndefined();
  });
});

describe("the sound", () => {
  it("is made once for an item, and again in a later ritual", () => {
    let time = 1_000_000;
    const { hasNew } = createNews(() => time);
    expect(hasNew([])).toBe(false);
    expect(hasNew(["Headhunter 0,9"])).toBe(true);
    time += 60_000;
    expect(hasNew(["Headhunter 0,9"])).toBe(false);
    expect(hasNew(["Headhunter 0,9", "Mageblood 2,1"])).toBe(true);
    time += 10 * 60_000;
    expect(hasNew(["Headhunter 0,9"])).toBe(true);
  });
});

describe("ensureRitualAlert", () => {
  const config = {
    configVersion: 37,
    widgets: [{ wmId: 4, wmType: "menu" }],
  } as unknown as Config;

  it("adds the alert switched off, and only once", () => {
    const result = ensureRitualAlert(config);
    expect(result.configVersion).toBe(37);
    expect(result.widgets.at(-1)).toMatchObject({
      wmId: 5,
      wmType: RITUAL_ALERT,
      enabled: false,
      items: DEFAULT_WATCHED,
    });
    expect(ensureRitualAlert(result)).toBe(result);
  });
});
