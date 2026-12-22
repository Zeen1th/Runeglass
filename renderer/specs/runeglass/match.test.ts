import { describe, expect, it } from "vitest";
import { createCatalog, matchReward } from "@/web/runeglass/match";

const catalog = createCatalog({
  items: [
    "Divine Orb",
    "Exalted Orb",
    "Greater Exalted Orb",
    "Perfect Exalted Orb",
    "Chaos Orb",
    "Greater Chaos Orb",
    "Orb of Annulment",
    "Orb of Augmentation",
    "Greater Orb of Augmentation",
    "Vision Rune",
    "Lesser Vision Rune",
    "Greater Vision Rune",
    "Lesser Jeweller's Orb",
    "The Greatwolf's Rune of Willpower",
    "The Greatwolf's Rune of Claws",
    "Uncut Skill Gem (Level 18)",
    "Uncut Skill Gem (Level 19)",
    "Uncut Skill Gem (Level 9)",
    "Katla's Gloom",
  ],
  gems: ["Skyfall", "Leylines", "Healing Runes"],
});
const match = (text: string) => matchReward(text, catalog);
const item = (name: string, quantity: number | null) => ({
  kind: "item",
  name,
  quantity,
});

describe("matchReward", () => {
  it.each([
    ["3x Greater Chaos Orb", item("Greater Chaos Orb", 3)],
    ["lx The Greatwolf's Rune of Claws", item("The Greatwolf's Rune of Claws", 1)],
    ["IOX Divine Orb", item("Divine Orb", 10)],
    ["•IX Orb of Annulment", item("Orb of Annulment", 1)],
    [
      "•X lx The Greatwolfs Rune of Willpower",
      item("The Greatwolf's Rune of Willpower", 1),
    ],
    ["I lx The Greatwolf's Rune of Claws", item("The Greatwolf's Rune of Claws", 1)],
    ["lx Lesser Jeweller's Orb I", item("Lesser Jeweller's Orb", 1)],
    ["2x Orb of Annulnunt", item("Orb of Annulment", 2)],
    ["3x Pelfect Exalted Orb", item("Perfect Exalted Orb", 3)],
    ["3x Greater Orb. Of Augtnentation", item("Greater Orb of Augmentation", 3)],
    ["lx Uncut Skill Gem (Level 19)", item("Uncut Skill Gem (Level 19)", 1)],
    ["lx Uncut Skill Geni (Level 19)", item("Uncut Skill Gem (Level 19)", 1)],
  ])("reads %s", (text, expected) => {
    expect(match(text)).toEqual(expected);
  });

  it("keeps the name but not the quantity when the quantity is missing", () => {
    expect(match("The Greatwolf's Rune of Claws")).toEqual(
      item("The Greatwolf's Rune of Claws", null),
    );
    expect(match("?x Divine Orb")).toEqual(item("Divine Orb", null));
  });

  it("never swaps near-identical names", () => {
    expect(match("lx Greater Vision Rune")).toEqual(item("Greater Vision Rune", 1));
    expect(match("lx Lesser Vision Rune")).toEqual(item("Lesser Vision Rune", 1));
    expect(match("lx Vision Rune")).toEqual(item("Vision Rune", 1));
    expect(match("lx eater Vision Rune").kind).toBe("unknown");
    expect(match("lx Uncut Skill Gem (Level 1)").kind).toBe("unknown");
    expect(match("lx Uncut Skill Gem (Level I9)").kind).toBe("unknown");
    expect(match("lx Uncut Skill Gem").kind).toBe("unknown");
  });

  it.each([
    ["Unique Sword", "Sword"],
    ["Unique Two Hand Mace", "Two Hand Mace"],
    ["Unique One Hand Mace", "One Hand Mace"],
    ["Unique Talisjnan", "Talisman"],
    ["Unique Anutlet", "Amulet"],
    ["Unique Wand i,", "Wand"],
    ["Unique Ring", "Ring"],
    ["Unique Bow", "Bow"],
    ["Unique Boots", "Boots"],
    ["lx Unique Belt", "Belt"],
  ])("%s is a random unique", (text, group) => {
    expect(match(text)).toEqual({ kind: "unique", group });
  });

  it.each([
    ["Skill Level 20: Skyfall", "Skyfall"],
    ["Skill: Leylines", "Leylines"],
    ["Suppon: Healing Runes", "Healing Runes"],
    ["Rare Unique Itenn", "Rare Unique Item"],
    ["Very Rare Unique item", "Very Rare Unique Item"],
    ["5x Randonl Currency", "Random Currency"],
  ])("%s has no market price", (text, name) => {
    expect(match(text)).toEqual({ kind: "unpriced", name });
  });

  it.each(["", "X", "p Search here", "lx Katla's C,100111", "puebl OMI 5FbTüfi"])(
    "gives up on %j",
    (text) => {
      expect(match(text)).toEqual({ kind: "unknown", text });
    },
  );
});
