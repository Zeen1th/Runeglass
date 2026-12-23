<template>
  <div :class="$style.layer">
    <div
      v-if="view.kind === 'prices'"
      :key="shownAt"
      :class="[$style.column, onLeft && $style.onLeft]"
      :style="columnStyle"
    >
      <price-label
        v-for="(row, i) in view.rows"
        :key="i"
        :class="$style.row"
        :style="{ top: `${row.top * 100}%` }"
        :priced="row.priced"
        :best="i === view.best"
        :market="view.market"
        :currency="currency"
      />
      <div v-if="age" :class="[$style.row, $style.age]" :style="ageStyle">
        {{ t("panel_prices.age", [age]) }}
      </div>
    </div>
    <div
      v-else-if="view.kind === 'message'"
      :class="$style.message"
      role="status"
    >
      {{
        t(`panel_prices.message.${view.message}`, [
          view.message === "row_unreadable" ? itemKey : (config.hotkey ?? ""),
        ])
      }}
    </div>
  </div>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";
import { createPanelPricesWidget, PANEL_PRICES } from "./widget";

export default {
  widget: {
    type: PANEL_PRICES,
    instances: "single",
    initInstance: createPanelPricesWidget,
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { PanelErrorCode, PanelRect } from "@ipc/types";
import { GEM_NS_NAMES, ITEM_NS_NAMES } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import { AppConfig } from "@/web/Config";
import type {
  PriceCheckWidget,
  WidgetManager,
} from "@/web/overlay/interfaces";
import { uniqueArt } from "./icons";
import { createCatalog, UNIQUE_GROUPS, type Catalog } from "./match";
import { estimateUnique } from "./pricing";
import PriceLabel from "./PriceLabel.vue";
import { createRowCheck, type PointedRow } from "./row";
import { openReward, rowItem } from "./row-item";
import { createScan, MESSAGES } from "./scan";
import type { MarketSnapshot } from "./types";
import { useMarket } from "./useMarket";
import type { PanelPricesWidget } from "./widget";

/** Pictures of the uniques that random unique rewards are shown with. */
function labelArt(market: MarketSnapshot): Set<string> {
  const art = new Set<string>();
  for (const group of Object.keys(UNIQUE_GROUPS)) {
    const estimate = estimateUnique(group, market.uniques);
    for (const unique of [estimate?.typical, estimate?.best]) {
      const src = unique && uniqueArt(unique);
      if (src) art.add(src);
    }
  }
  return art;
}

const MINUTE = 60_000;
const STALE_AFTER = 2 * 60 * MINUTE;
/** Room a label with a long "up to" part needs, in label font sizes. */
const LABEL_WIDTH = 17;

const props = defineProps<{ config: PanelPricesWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18n();
const { market, touch } = useMarket();
watch(market, (fresh) => {
  // Fetched ahead, so the labels do not appear with empty places in them.
  if (fresh) for (const src of labelArt(fresh)) new Image().src = src;
});
const { xchgRateCurrency } = usePoeninja();

const currency = computed(() =>
  xchgRateCurrency.value?.id === "chaos" ? "chaos" : "exalted",
);

let catalog: Catalog | undefined;
let catalogMarket: unknown;
function currentCatalog() {
  // The market can list new items before the app's own data knows them.
  if (!catalog || catalogMarket !== market.value) {
    catalogMarket = market.value;
    catalog = createCatalog({
      items: [...ITEM_NS_NAMES(), ...Object.keys(market.value?.prices ?? {})],
      gems: GEM_NS_NAMES(),
    });
  }
  return catalog;
}

const reread = (scanId: number, rect: PanelRect, scale: number) => {
  Host.sendEvent({
    name: "CLIENT->MAIN::panel-reread",
    payload: { scanId, rect, scale },
  });
};

const { view, trigger, dismiss, tell, onLines, onError } = createScan({
  capture(scanId) {
    Host.sendEvent({ name: "CLIENT->MAIN::panel-capture", payload: { scanId } });
  },
  reread,
  watch(active) {
    Host.sendEvent({ name: "CLIENT->MAIN::panel-watch", payload: { active } });
  },
  catalog: currentCatalog,
  market: () => market.value,
});

interface Press {
  position: { x: number; y: number };
  focusOverlay: boolean;
  /** Size of the picture, to turn its pixels into the overlay's. */
  width: number;
  height: number;
}

/** Opens the price card for a row, the same way as for an item copied from the game. */
function showRow(row: PointedRow, press: Press) {
  dismiss();
  const scaleX = wm.size.value.width / press.width;
  const scaleY = wm.size.value.height / press.height;
  const { x, y, w, h } = row.panel;
  const item = rowItem(row);
  Host.selfDispatch({
    name: "MAIN->CLIENT::item-text",
    payload: {
      target: "price-check",
      clipboard: "",
      ...(item ? { item } : { reward: openReward(row, market.value) }),
      beside: { x: x * scaleX, y: y * scaleY, w: w * scaleX, h: h * scaleY },
      position: press.position,
      focusOverlay: press.focusOverlay,
    },
  });
  if (press.focusOverlay) {
    Host.sendEvent({
      name: "CLIENT->MAIN::focus-overlay",
      payload: undefined,
    });
  }
}

/** The price check key also works where nothing can be read, so a broken reader is said once. */
let toldBroken = false;
function rowFailed(problem: "unreadable" | PanelErrorCode) {
  if (problem === "missing" || problem === "no-english") {
    if (toldBroken) return;
    toldBroken = true;
    tell(MESSAGES[problem]);
  } else {
    tell("row_unreadable");
  }
}

const rowCheck = createRowCheck<Press>({
  reread,
  catalog: currentCatalog,
  found: showRow,
  failed: rowFailed,
});

const itemKey = computed(() => {
  const { hotkey, hotkeyHold } = AppConfig<PriceCheckWidget>("price-check")!;
  return [hotkeyHold, hotkey].filter(Boolean).join(" + ");
});

const listeners = [
  Host.onEvent("MAIN->CLIENT::row-lines", (reading) => {
    if (!Host.isElectron) return;
    touch();
    rowCheck.start(reading, reading);
  }),
  Host.onEvent("MAIN->CLIENT::row-error", ({ code }) => {
    // Without a picture there is no telling whether the mouse was on a reward at all.
    if (Host.isElectron && code !== "failed" && code !== "timeout") {
      rowFailed(code);
    }
  }),
  Host.onEvent("MAIN->CLIENT::panel-lines", rowCheck.onLines),
  Host.onEvent("MAIN->CLIENT::panel-error", rowCheck.onError),
  Host.onEvent("MAIN->CLIENT::widget-action", ({ target }) => {
    // The app can also be open in a browser, where the labels would match nothing.
    if (target !== "panel-scan" || !Host.isElectron) return;
    touch();
    trigger();
  }),
  Host.onEvent("MAIN->CLIENT::panel-lines", onLines),
  Host.onEvent("MAIN->CLIENT::panel-error", onError),
  Host.onEvent("MAIN->CLIENT::panel-dismiss", dismiss),
  Host.onEvent("MAIN->OVERLAY::focus-change", ({ game }) => {
    if (game) touch();
  }),
];
onUnmounted(() => {
  for (const listener of listeners) listener.abort();
});

const shownAt = shallowRef(0);
watch(view, ({ kind }) => {
  if (kind === "prices" || kind === "message") {
    shownAt.value = Date.now();
    wm.show(props.config.wmId);
  } else {
    wm.hide(props.config.wmId);
  }
});

const fontSize = computed(() =>
  view.value.kind === "prices"
    ? Math.max(12, view.value.textHeight * wm.size.value.height * 1.02)
    : 16,
);
/** The panel's width in label font sizes, measured from the end of its text. */
const PANEL_WIDTH = 27;
/** From the end of the text to just past the panel's frame. */
const margin = computed(() => fontSize.value * 1.15);
const onLeft = computed(
  () =>
    view.value.kind === "prices" &&
    (1 - view.value.right) * wm.size.value.width - margin.value <
      LABEL_WIDTH * fontSize.value,
);
const columnStyle = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const { width } = wm.size.value;
  return {
    fontSize: `${fontSize.value}px`,
    ...(onLeft.value
      ? { right: `${(1 - view.value.right) * width + fontSize.value * PANEL_WIDTH}px` }
      : { left: `${view.value.right * width + margin.value}px` }),
  };
});

const age = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const old = shownAt.value - view.value.market.fetchedAt;
  if (old < STALE_AFTER) return undefined;
  const hours = Math.floor(old / (60 * MINUTE));
  return hours < 48
    ? t("panel_prices.hours", [hours])
    : t("panel_prices.days", [Math.floor(hours / 24)]);
});
const ageStyle = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const last = view.value.rows.at(-1)!.top;
  return { top: `calc(${last * 100}% + 2.4em)` };
});
</script>

<style lang="postcss" module>
.layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.column {
  position: absolute;
  top: 0;
  height: 100%;
  animation: reveal 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.row {
  position: absolute;
  left: 0;
  transform: translateY(-50%);
}

.onLeft .row {
  right: 0;
  left: auto;
}

.age {
  padding: 0.3em 0.6em;
  font-size: 0.8em;
  line-height: 1.2;
  white-space: nowrap;
  color: #f0c987;
  background: rgb(23 18 12 / 0.94);
  border-radius: 2px;
}

.message {
  position: absolute;
  top: 14%;
  left: 50%;
  max-width: 46rem;
  padding: 0.7rem 1.1rem;
  font-family: Fontin, FrizQuadrataC, serif;
  font-size: 1.1rem;
  line-height: 1.35;
  text-align: center;
  text-wrap: balance;
  color: #f3e9d6;
  background: rgb(23 18 12 / 0.95);
  border: 1px solid rgb(196 180 150 / 0.35);
  border-radius: 3px;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.5);
  transform: translateX(-50%);
}

@keyframes reveal {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 -1em 0 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .column {
    animation: none;
  }
}
</style>
