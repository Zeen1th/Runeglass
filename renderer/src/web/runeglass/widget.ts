import type { Widget } from "@/web/overlay/widgets";
import type { Config } from "@/web/Config";

export const PANEL_PRICES = "panel-prices";

export interface PanelPricesWidget extends Widget {
  hotkey: string | null;
}

export const createPanelPricesWidget = (): PanelPricesWidget => ({
  wmId: 0,
  wmType: PANEL_PRICES,
  wmTitle: "",
  wmWants: "hide",
  wmZorder: null,
  wmFlags: ["menu::skip"],
  hotkey: "F6",
});

/**
 * Settings from EE2 do not know this widget. It is added here rather than in the numbered settings
 * upgrades, because those numbers belong to EE2 and would clash with its next release.
 */
export function ensurePanelPrices(config: Config): Config {
  if (config.widgets.some((w) => w.wmType === PANEL_PRICES)) return config;
  const widget = createPanelPricesWidget();
  widget.wmId = Math.max(0, ...config.widgets.map((w) => w.wmId)) + 1;
  const taken = JSON.stringify(config).includes(`"${widget.hotkey}"`);
  if (taken) widget.hotkey = null;
  return { ...config, widgets: [...config.widgets, widget] };
}
