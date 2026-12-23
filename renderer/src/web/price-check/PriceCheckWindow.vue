<template>
  <div
    style="top: 0; left: 0; height: 100%; width: 100%; position: absolute"
    class="pointer-events-none flex h-full grow"
    :class="{
      'flex-row': clickPosition === 'stash',
      'flex-row-reverse': clickPosition === 'inventory',
    }"
  >
    <div
      v-if="!isBrowserShown"
      class="layout-column shrink-0"
      style="width: var(--game-panel)"
    ></div>
    <div
      id="price-window"
      class="layout-column relative shrink-0 text-gray-200"
      :class="{ 'pointer-events-auto bg-gray-900': isBrowserShown }"
      style="width: 28.75rem"
    >
      <check-position-circle
        v-if="showCheckPos"
        :position="checkPosition"
        style="z-index: -1"
      />
      <div
        id="price-card"
        ref="cardEl"
        :class="[
          $style.card,
          $style[closeSide],
          placed ? $style.placed : $style[clickPosition],
          dragging && $style.dragging,
        ]"
        :style="
          placed
            ? { left: `${placed.x}px`, top: `${placed.y}px` }
            : { top: `${cardTop}px` }
        "
        @pointerdown="pickUp"
        @dblclick="resetPlace"
      >
        <button
          v-if="advancedCheck"
          :class="$style.close"
          :title="t('price_card.close')"
          :aria-label="t('price_card.close')"
          @click="closePriceCheck"
        >
          <i class="fas fa-times" />
        </button>
        <background-info />
        <reward-card v-if="reward" :reward="reward" />
        <template v-else-if="item?.isErr()">
          <ui-error-box class="m-4" data-card-handle>
            <template #name>{{ t(item.error.name) }}</template>
            <template #actions
              ><reload-trade-data
                :item-text="item.error.rawText"
                :pos="checkPosition"
            /></template>
            <p>
              {{
                item.error.format
                  ? t(item.error.message, item.error.format)
                  : t(item.error.message)
              }}
            </p>
          </ui-error-box>
          <pre
            class="m-4 max-h-64 overflow-y-auto overflow-x-hidden bg-gray-900 p-2"
            >{{ item.error.rawText }}</pre>
        </template>
        <template v-else-if="item?.isOk()">
          <unidentified-resolver
            :item="item.value"
            @identify="handleIdentification($event)"
          />
          <checked-item
            v-if="isLeagueSelected"
            :item="item.value"
            :advanced-check="advancedCheck"
          />
        </template>
        <div v-if="isBrowserShown" class="truncate bg-gray-900 px-6 py-2">
          <i18n-t keypath="app.toggle_browser_hint" tag="div">
            <span class="bg-gray-400 px-1 text-gray-900">{{ overlayKey }}</span>
          </i18n-t>
        </div>
      </div>
    </div>
    <webview
      v-if="isBrowserShown"
      ref="iframeEl"
      class="pointer-events-auto flex-1"
      width="100%"
      height="100%"
    />
    <div v-else class="layout-column min-w-0 flex-1">
      <div
        class="flex"
        :class="{
          'flex-row': clickPosition === 'stash',
          'flex-row-reverse': clickPosition === 'inventory',
        }"
      >
        <related-items
          v-if="showRelated && item?.isOk()"
          class="pointer-events-auto"
          :item="item.value"
          :click-position="clickPosition"
        />
        <rate-limiter-state class="pointer-events-auto" />
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import {
  defineComponent,
  inject,
  PropType,
  shallowRef,
  watch,
  computed,
  nextTick,
  provide,
  ref,
} from "vue";
import { Result, ok, err } from "neverthrow";
import { useI18n } from "vue-i18n";
import { useElementSize } from "@vueuse/core";
import type { PanelRect } from "@ipc/types";
import UiErrorBox from "@/web/ui/UiErrorBox.vue";
import CheckedItem from "./CheckedItem.vue";
import BackgroundInfo from "./BackgroundInfo.vue";
import { MainProcess, Host } from "@/web/background/IPC";
import { usePoeninja } from "../background/Prices";
import { useLeagues } from "@/web/background/Leagues";
import { AppConfig } from "@/web/Config";
import { ItemCategory, ItemRarity, parseClipboard, ParsedItem } from "@/parser";
import RelatedItems from "./related-items/RelatedItems.vue";
import RateLimiterState from "./trade/RateLimiterState.vue";
import UnidentifiedResolver from "./unidentified-resolver/UnidentifiedResolver.vue";
import CheckPositionCircle from "./CheckPositionCircle.vue";
import {
  PriceCheckWidget,
  WidgetManager,
  WidgetSpec,
} from "../overlay/interfaces";
import { loadUltraLateItems } from "@/assets/data";
import { clampToScreen, nextTo, useCardDrag } from "../runeglass/card/drag";
import RewardCard from "../runeglass/card/RewardCard.vue";
import type { OpenReward } from "../runeglass/row-item";
import ReloadTradeData from "./fallback/ReloadTradeData.vue";

type ParseError = {
  name: string;
  message: string;
  rawText: ParsedItem["rawText"];
  format?: string[];
};

export default defineComponent({
  widget: {
    type: "price-check",
    instances: "single",
    initInstance: (): PriceCheckWidget => {
      return {
        wmId: 0,
        wmType: "price-check",
        wmTitle: "",
        wmWants: "hide",
        wmZorder: "exclusive",
        wmFlags: ["hide-on-blur", "menu::skip"],
        showRateLimitState: false,
        apiLatencySeconds: 2,
        collapseListings: "api",
        smartInitialSearch: true,
        lockedInitialSearch: true,
        activateStockFilter: false,
        builtinBrowser: false,
        hotkey: "D",
        hotkeyHold: "Ctrl",
        hotkeyLocked: "Ctrl + Alt + D",
        showSeller: false,
        searchStatRange: 10,
        showCursor: true,
        requestPricePrediction: false,
        // New Settings EE2
        defaultAllSelected: false,
        itemHoverTooltip: "keybind",
        alwaysShowTier: false,
        coreCurrency: "exalted",
        currencyVolume: "both",
        initialDelay: 48,
        defaultCurrency: null,
        listingType: "securable",
        savedAugments: {},
        showItemCheck: true,
      };
    },
  } satisfies WidgetSpec,
  components: {
    CheckedItem,
    UnidentifiedResolver,
    BackgroundInfo,
    RelatedItems,
    RateLimiterState,
    CheckPositionCircle,
    UiErrorBox,
    ReloadTradeData,
    RewardCard,
  },
  props: {
    config: {
      type: Object as PropType<PriceCheckWidget>,
      required: true,
    },
  },
  setup(props) {
    const leagueId = computed(() => AppConfig().leagueId);

    watch(
      () => leagueId.value,
      () => {
        // still need this for when leagueId changes
        loadUltraLateItems();
      },
      { immediate: true },
    );

    const wm = inject<WidgetManager>("wm")!;
    const { queuePricesFetch } = usePoeninja();

    nextTick(() => {
      props.config.wmWants = "hide";
      props.config.wmFlags = ["hide-on-blur", "menu::skip"];
    });

    const item = ref<null | Result<ParsedItem, ParseError>>(null);
    /** Shown in place of `item` for a reward that is not one certain item. */
    const reward = shallowRef<OpenReward | null>(null);
    /** The panel a reward was read from, which the card must not cover. */
    const beside = shallowRef<PanelRect | null>(null);
    const advancedCheck = shallowRef(false);
    const checkPosition = shallowRef({ x: 1, y: 1 });

    MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
      if (e.target !== "price-check") return;
      performance.mark("price-check-event");

      hovering.value = e.focusOverlay ? null : e.position;
      if (Host.isElectron && !e.focusOverlay) {
        // everything in CSS pixels
        const width = 28.75 * AppConfig().fontSize;
        const screenX =
          e.position.x - window.screenX > window.innerWidth / 2
            ? window.screenX +
              window.innerWidth -
              wm.poePanelWidth.value -
              width
            : window.screenX + wm.poePanelWidth.value;
        MainProcess.sendEvent({
          name: "OVERLAY->MAIN::track-area",
          payload: {
            holdKey: props.config.hotkeyHold,
            closeThreshold: 2.5 * AppConfig().fontSize,
            from: e.position,
            area: {
              x: screenX,
              y: window.screenY,
              width,
              height: window.innerHeight,
            },
            dpr: window.devicePixelRatio,
          },
        });
      }
      closeBrowser();
      wm.show(props.config.wmId);
      checkPosition.value = e.position;
      advancedCheck.value = e.focusOverlay;
      performance.mark("price-check-start-handling-item");
      beside.value = e.beside ?? null;
      reward.value = (e.reward as OpenReward | undefined) ?? null;
      item.value = reward.value
        ? null
        : handleItemPaste({
            clipboard: e.clipboard,
            item: e.item as ParsedItem,
          });

      if (reward.value || item.value?.isOk()) {
        queuePricesFetch();
      }
      performance.mark("price-check-event-end");
    });

    function handleItemPaste(e: { clipboard: string; item: ParsedItem }) {
      const newItem = (e.item ? ok(e.item) : parseClipboard(e.clipboard))
        .andThen((item) =>
          (item.category === ItemCategory.HeistContract &&
            item.rarity !== ItemRarity.Unique) ||
          (item.category === ItemCategory.Sentinel &&
            item.rarity !== ItemRarity.Unique)
            ? err("item.unknown")
            : ok(item),
        )
        .mapErr((err) => {
          if (err.startsWith("item.wrong_language")) {
            const [errName, gameLang, eeLang] = err.split("|");
            return {
              name: `${errName}`,
              message: `${errName}_help`,
              rawText: e.clipboard,
              format: [gameLang, eeLang],
            };
          }

          return {
            name: `${err}`,
            message: `${err}_help`,
            rawText: e.clipboard,
          };
        });
      performance.mark("price-check-parse-end");
      return newItem;
    }

    function handleIdentification(identified: ParsedItem) {
      item.value = ok(identified);
    }

    MainProcess.onEvent("MAIN->OVERLAY::hide-exclusive-widget", () => {
      wm.hide(props.config.wmId);
    });

    watch(
      () => props.config.wmWants,
      (state) => {
        if (state === "hide") {
          hovering.value = null;
          closeBrowser();
        }
      },
    );

    const leagues = useLeagues();
    const isBrowserShown = computed(() =>
      props.config.wmFlags.includes("has-browser"),
    );
    const overlayKey = computed(() => AppConfig().overlayKey);
    const showCheckPos = computed(
      () => wm.active.value && props.config.showCursor,
    );
    const isLeagueSelected = computed(() => Boolean(leagues.selectedId.value));
    const clickPosition = computed(() => {
      if (isBrowserShown.value) {
        return "inventory";
      } else {
        return checkPosition.value.x > window.screenX + window.innerWidth / 2
          ? "inventory"
          : "stash";
        // or {chat, vendor, center of screen}
      }
    });

    watch(isBrowserShown, (isShown) => {
      if (isShown) {
        wm.setFlag(props.config.wmId, "hide-on-blur", false);
        wm.setFlag(props.config.wmId, "invisible-on-blur", true);
      } else {
        wm.setFlag(props.config.wmId, "invisible-on-blur", false);
        wm.setFlag(props.config.wmId, "hide-on-blur", true);
      }
    });

    function closePriceCheck() {
      if (AppConfig().overlayAlwaysClose) {
        Host.sendEvent({
          name: "OVERLAY->MAIN::focus-game",
          payload: undefined,
        });
      } else if (isBrowserShown.value || !Host.isElectron) {
        wm.hide(props.config.wmId);
      } else {
        Host.sendEvent({
          name: "OVERLAY->MAIN::focus-game",
          payload: undefined,
        });
      }
    }

    const cardEl = shallowRef<HTMLElement | null>(null);
    const { height: cardHeight } = useElementSize(cardEl);
    /** Level with the item, but always whole on the screen. */
    const cardTop = computed(() => {
      const rem = AppConfig().fontSize;
      const level = checkPosition.value.y - window.screenY - 2.5 * rem;
      const lowest = wm.size.value.height - cardHeight.value - rem;
      return Math.max(rem, Math.min(level, lowest));
    });

    const side = computed(() => (beside.value ? "panel" : clickPosition.value));
    const place = computed({
      get: () =>
        isBrowserShown.value ? undefined : props.config.cardPlace?.[side.value],
      set(at) {
        props.config.cardPlace = {
          ...props.config.cardPlace,
          [side.value]: at,
        };
      },
    });
    const drag = useCardDrag(cardEl, place);
    /** Where the card was dragged to, for this side of the screen. */
    const placed = computed(() => {
      const card = {
        width: 21 * AppConfig().fontSize,
        height: cardHeight.value,
      };
      const at =
        drag.position.value ??
        (beside.value && !isBrowserShown.value
          ? {
              x: nextTo(beside.value, card.width, wm.size.value.width),
              y: cardTop.value,
            }
          : undefined);
      return at && clampToScreen(at, card, wm.size.value);
    });
    /** The close button goes on the side with room for it. */
    const closeSide = computed(() => {
      const onRight = placed.value
        ? placed.value.x > wm.size.value.width / 2
        : clickPosition.value === "inventory";
      return onRight ? "closeLeft" : "closeRight";
    });

    /** Item position while the card only stays open near the mouse, before a click pins it. */
    const hovering = shallowRef<{ x: number; y: number } | null>(null);
    function pickUp(e: PointerEvent) {
      hovering.value = null;
      drag.down(e);
    }
    watch(
      () => [hovering.value, placed.value, cardHeight.value] as const,
      ([from, at, height]) => {
        // The mouse has to be able to reach a card that was moved elsewhere.
        if (!from || !at || !height || !Host.isElectron) return;
        const gap = 8;
        MainProcess.sendEvent({
          name: "OVERLAY->MAIN::track-area",
          payload: {
            holdKey: props.config.hotkeyHold,
            closeThreshold: 2.5 * AppConfig().fontSize,
            from,
            area: {
              x: window.screenX + at.x - gap,
              y: window.screenY + at.y - gap,
              width: 21 * AppConfig().fontSize + 2 * gap,
              height: height + 2 * gap,
            },
            dpr: window.devicePixelRatio,
          },
        });
      },
    );

    const iframeEl = shallowRef<HTMLIFrameElement | null>(null);

    function showBrowser(url: string) {
      wm.setFlag(props.config.wmId, "has-browser", true);
      nextTick(() => {
        iframeEl.value!.src = url;
      });
    }

    function closeBrowser() {
      wm.setFlag(props.config.wmId, "has-browser", false);
    }

    provide<(url: string) => void>("builtin-browser", showBrowser);

    const { t } = useI18n();

    return {
      t,
      clickPosition,
      isBrowserShown,
      iframeEl,
      closePriceCheck,
      cardEl,
      cardTop,
      placed,
      closeSide,
      dragging: drag.dragging,
      pickUp,
      resetPlace: drag.reset,
      showRelated: computed(() => Boolean(AppConfig().extraTools)),
      showCheckPos,
      checkPosition,
      item,
      reward,
      advancedCheck,
      handleIdentification,
      overlayKey,
      isLeagueSelected,
    };
  },
});
</script>

<style lang="postcss" module>
.card {
  position: absolute;
  display: flex;
  flex-direction: column;
  width: 21rem;
  max-height: calc(100% - 2rem);
  pointer-events: auto;
  background: #1f1912;
  border: 1px solid #4c4231;
  box-shadow: 0 6px 18px rgb(0 0 0 / 0.55);

  > * {
    min-height: 0;
  }
}

.inventory {
  right: 0.5rem;
}

.stash {
  left: 0.5rem;
}

.placed {
  position: fixed;
}

.card [data-card-handle] {
  cursor: grab;
  user-select: none;
}

.dragging,
.dragging [data-card-handle] {
  cursor: grabbing;
}

.close {
  position: absolute;
  top: -1px;
  width: 1.75rem;
  height: 1.75rem;
  color: #c4b496;
  background: #1f1912;
  border: 1px solid #4c4231;

  &:hover {
    color: #f8efdc;
    background: #7c2f22;
  }
}

.closeLeft .close {
  right: calc(100% + 0.25rem);
}

.closeRight .close {
  left: calc(100% + 0.25rem);
}
</style>
