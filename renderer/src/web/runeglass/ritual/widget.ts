import type { Widget } from "@/web/overlay/widgets";
import type { Config } from "@/web/Config";
import { DEFAULT_WATCHED, type WatchedItem } from "./watch-list";

export const RITUAL_ALERT = "ritual-alert";

export interface RitualAlertWidget extends Widget {
  enabled: boolean;
  sound: boolean;
  items: WatchedItem[];
}

export const createRitualAlertWidget = (): RitualAlertWidget => ({
  wmId: 0,
  wmType: RITUAL_ALERT,
  wmTitle: "",
  wmWants: "hide",
  wmZorder: null,
  wmFlags: ["menu::skip"],
  enabled: false,
  sound: true,
  items: DEFAULT_WATCHED.map((item) => ({ ...item })),
});

/** Added here and not in EE2's numbered settings upgrades, like the panel prices. */
export function ensureRitualAlert(config: Config): Config {
  if (config.widgets.some((w) => w.wmType === RITUAL_ALERT)) return config;
  const widget = createRitualAlertWidget();
  widget.wmId = Math.max(0, ...config.widgets.map((w) => w.wmId)) + 1;
  return { ...config, widgets: [...config.widgets, widget] };
}
