import { describe, expect, it } from "vitest";
import { createTotal } from "@/web/runeglass/card/total";

const chaos = { name: "Chaos Orb", icon: "c.png", count: 14, value: 7, estimate: false };
const bow = { name: "Doom Song", icon: "b.png", count: 1, value: 2, estimate: true };

describe("running total", () => {
  it("adds up and keeps one picture per kind of item", () => {
    const total = createTotal();
    total.add(chaos);
    total.add({ ...chaos, count: 6, value: 3 });
    total.add(bow);
    expect(total.entries.value.map((e) => [e.name, e.count])).toEqual([
      ["Chaos Orb", 20],
      ["Doom Song", 1],
    ]);
    expect(total.sum.value).toBe(12);
    expect(total.estimate.value).toBe(true);
  });
  it("keeps two estimated items apart even with the same name", () => {
    const total = createTotal();
    total.add(bow);
    total.add(bow);
    expect(total.entries.value).toHaveLength(2);
  });
  it("removes one item and clears", () => {
    const total = createTotal();
    total.add(chaos);
    total.add(bow);
    total.remove(total.entries.value[0].id);
    expect(total.sum.value).toBe(2);
    total.clear();
    expect(total.sum.value).toBe(0);
    expect(total.entries.value).toEqual([]);
  });
});
