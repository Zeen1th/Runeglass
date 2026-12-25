import { beforeEach, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, ITEM_BY_REF } from "@/assets/data";
import { findIcon } from "@/web/runeglass/icons";

beforeEach(async () => {
  vi.resetAllMocks();
  setupTests();
  await init("en");
});

it("fills in pictures that the item data has none for", () => {
  expect(findIcon("Greatsword")).toMatch(/\/2HGreatSword12\.webp$/);
  expect(findIcon("Bramblejack", true)).toMatch(/^https:/);
});

it("keeps the pictures the item data does have", () => {
  expect(ITEM_BY_REF("ITEM", "Siege Crossbow")![0].icon).toMatch(
    /^https:\/\/web\.poecdn\.com\//,
  );
});
