import { describe, expect, it } from "vitest";
import type { Config } from "@/web/Config";
import { ensurePanelPrices, PANEL_PRICES } from "@/web/runeglass/widget";

const config = (over = {}) =>
  ({
    configVersion: 37,
    commands: [],
    widgets: [{ wmId: 4, wmType: "menu" }],
    ...over,
  }) as unknown as Config;

describe("ensurePanelPrices", () => {
  it("adds the widget to settings from EE2 and leaves the version alone", () => {
    const result = ensurePanelPrices(config());
    expect(result.configVersion).toBe(37);
    expect(result.widgets.at(-1)).toMatchObject({
      wmId: 5,
      wmType: PANEL_PRICES,
      hotkey: "F6",
    });
  });

  it("changes nothing the second time", () => {
    const once = ensurePanelPrices(config());
    expect(ensurePanelPrices(once)).toBe(once);
  });

  it("does not take a key that is already in use", () => {
    const result = ensurePanelPrices(
      config({ commands: [{ text: "/hideout", hotkey: "F6", send: true }] }),
    );
    expect(result.widgets.at(-1)).toMatchObject({ hotkey: null });
  });
});
