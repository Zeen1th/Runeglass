<template>
  <div v-if="noUniqueSelection" :class="$style.card">
    <price-head
      :icon="look.icon"
      :name="look.name"
      :tone="look.tone"
      :count="count"
      :summary="summary"
      :wait="wait"
      :is-divine="item.info.refName === 'Divine Orb'"
      @add="addToTotal"
      @search="runSearch"
    />
    <price-graph
      v-if="week"
      :history="week.history"
      :currency="week.currency"
    />
    <card-row
      v-if="hasStats"
      :open="showStats"
      @toggle="showStats = !showStats"
    >
      {{ t("price_card.stats", [selectedStats, listedStats]) }}
    </card-row>
    <div
      v-if="hasStats"
      v-show="showStats"
      :class="[$style.pane, $style.stats]"
    >
      <filters-block
        :filters="itemFilters"
        :stats="itemStats"
        :item="item"
        :presets="presets"
        @preset="selectPreset"
        @submit="runSearch"
      >
        <template #name>
          <filter-name :filters="itemFilters" :item="item" />
        </template>
      </filters-block>
    </div>
    <card-row :open="showOffers" @toggle="toggleOffers">
      <template v-if="offerList && offerList.offers.length">
        <template v-if="!showOffers">
          <money-text
            v-for="(offer, i) in offerList.offers.slice(0, 4)"
            :key="i"
            :value="money.showOffer(offer)"
          />
        </template>
        <span :class="showOffers || 'ml-auto'">{{
          t("price_card.for_sale", [offerList.total])
        }}</span>
      </template>
      <template v-else>{{ t("price_card.offers") }}</template>
    </card-row>
    <div v-show="showOffers" :class="$style.pane">
      <filters-block
        v-if="!hasStats"
        class="mb-2"
        :filters="itemFilters"
        :stats="itemStats"
        :item="item"
        :presets="presets"
        @preset="selectPreset"
        @submit="doSearch = true"
      >
        <template v-if="!item.stackSize" #name>
          <filter-name :filters="itemFilters" :item="item" />
        </template>
      </filters-block>
      <price-trend :item="item" :filters="itemFilters" />
      <div
        v-if="wait !== null && summary.state !== 'loading'"
        class="py-2 text-gray-500"
      >
        {{ t("price_card.limit", [wait]) }}
      </div>
      <trade-listing
        v-if="tradeAPI === 'trade' && doSearch"
        v-show="wait === null"
        ref="tradeService"
        :class="hasStats && $style.short"
        :filters="itemFilters"
        :stats="itemStats"
        :item="item"
        @offers="offerList = $event"
        @failed="handleFailed"
      />
      <div v-if="hasStats && offerList?.total === 0" class="py-2">
        {{ t("price_card.widen") }}
      </div>
      <trade-bulk
        v-if="tradeAPI === 'bulk' && doSearch"
        v-show="wait === null"
        ref="tradeService"
        :filters="itemFilters"
        :item="item"
        @offers="offerList = $event"
        @failed="handleFailed"
      />
      <div v-if="!doSearch" class="flex items-center justify-between">
        <button
          v-if="summary.state !== 'changed'"
          class="btn"
          @click="doSearch = true"
          style="min-width: 5rem"
        >
          {{ t("Search") }}
        </button>
        <span v-else></span>
        <trade-links v-if="tradeAPI === 'trade'" :get-link="makeTradeLink" />
      </div>
      <item-check-links
        v-if="showItemCheck"
        class="mt-2"
        :item="item"
        :native="false"
      />
    </div>
    <total-strip />
  </div>
</template>

<script lang="ts">
import {
  defineComponent,
  PropType,
  watch,
  ref,
  shallowRef,
  nextTick,
  onUnmounted,
  computed,
} from "vue";
import { useI18n } from "vue-i18n";
import { ItemRarity, ParsedItem } from "@/parser";
import TradeListing from "./trade/TradeListing.vue";
import TradeBulk from "./trade/TradeBulk.vue";
import TradeLinks from "./trade/TradeLinks.vue";
import { apiToSatisfySearch, getTradeEndpoint } from "./trade/common";
import PriceTrend from "./trends/PriceTrend.vue";
import FiltersBlock from "./filters/FiltersBlock.vue";
import { createPresets } from "./filters/create-presets";
import FilterName from "./filters/FilterName.vue";
import { createTradeRequest } from "./trade/pathofexile-trade";
import { AppConfig } from "@/web/Config";
import { FilterPreset } from "./filters/interfaces";
import { PriceCheckWidget } from "../overlay/interfaces";
import { useLeagues } from "@/web/background/Leagues";
import ItemCheckLinks from "../item-check/ItemCheckLinks.vue";
import { usePoeninja } from "../background/Prices";
import {
  getCurrencyDetailsId,
  getDetailsId,
  isValuableBasetype,
} from "./trends/getDetailsId";
import type { DisplayValue } from "../runeglass/pricing";
import CardRow from "../runeglass/card/CardRow.vue";
import MoneyText from "../runeglass/card/MoneyText.vue";
import PriceGraph from "../runeglass/card/PriceGraph.vue";
import PriceHead from "../runeglass/card/PriceHead.vue";
import TotalStrip from "../runeglass/card/TotalStrip.vue";
import { itemLook } from "../runeglass/card/item-look";
import { priceHistory } from "../runeglass/card/history";
import { summarize, waitTime, type OfferList } from "../runeglass/card/offers";
import { runningTotal } from "../runeglass/card/total";
import { useMoney } from "../runeglass/card/useMoney";

export default defineComponent({
  name: "CheckedItem",
  emits: ["item-editor-selection"],
  components: {
    TradeListing,
    TradeBulk,
    TradeLinks,
    PriceTrend,
    FiltersBlock,
    FilterName,
    ItemCheckLinks,
    CardRow,
    MoneyText,
    PriceGraph,
    PriceHead,
    TotalStrip,
  },
  props: {
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    advancedCheck: {
      type: Boolean,
      required: true,
    },
  },
  setup(props, ctx) {
    const widget = computed(() => AppConfig<PriceCheckWidget>("price-check")!);
    const leagues = useLeagues();

    const presets = ref<{ active: string; presets: FilterPreset[] }>(null!);
    const itemFilters = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.filters,
    );
    const itemStats = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.stats,
    );
    const doSearch = ref(false);
    const tradeAPI = ref<"trade" | "bulk">("bulk");

    const { findPriceByQuery, initialLoading } = usePoeninja();
    const money = useMoney();
    /** Stays the way the player left it, unless the item needs a stat to be picked. */
    const showStats = ref(true);
    const showOffers = ref(true);
    const offerList = shallowRef<OfferList | null>(null);
    const searchFailed = ref(false);
    const edited = ref(false);

    /** divines for one, unless the market only knows the plain base of this item */
    const market = computed(() => {
      const query = getDetailsId(props.item);
      if (!query || isValuableBasetype(props.item)) return null;
      return findPriceByQuery(query);
    });
    const marketPrice = computed(() => market.value?.primaryValue ?? null);
    /** The last days in the currency the price is shown in. */
    type Shown = DisplayValue["currency"];
    const week = computed(() => {
      if (!market.value?.sparkline?.data) return null;
      const { primaryValue: now, sparkline } = market.value;
      const { refName } = props.item.info;
      const own = {
        now,
        // The market lists the divine's own week in chaos, all others in divines.
        changes:
          refName === "Divine Orb"
            ? sparkline.data.map((change) => (change === null ? null : 0))
            : sparkline.data,
      };
      const core = findPriceByQuery(getCurrencyDetailsId(money.currency.value));
      // A currency counted in itself never moves.
      const inCore =
        core?.sparkline?.data &&
        refName !== core.name &&
        (refName === "Divine Orb" || money.show(now).currency !== "div");
      const history = inCore
        ? priceHistory(own, {
            now: core.primaryValue,
            changes: core.sparkline.data,
          })
        : null;
      if (history) return { history, currency: money.currency.value as Shown };
      const inDivines = priceHistory(own);
      return inDivines && { history: inDivines, currency: "div" as Shown };
    });
    const selectedStats = computed(
      () =>
        itemStats.value.filter((stat) => !stat.disabled && !stat.not).length,
    );
    /** Those that are shown, and hidden ones that were picked anyway. */
    const listedStats = computed(
      () =>
        itemStats.value.filter(
          (stat) => !stat.not && (!stat.hidden || !stat.disabled),
        ).length,
    );
    /** The cheapest item of this kind says nothing about one with its own stats. */
    const needsStats = computed(
      () =>
        (props.item.rarity === ItemRarity.Rare ||
          props.item.rarity === ItemRarity.Magic) &&
        isValuableBasetype(props.item) &&
        !props.item.isUnidentified &&
        selectedStats.value === 0,
    );

    // TradeListing.vue OR TradeBulk.vue
    const tradeService = ref<{ execSearch(): void } | null>(null);

    watch(
      () => props.item,
      (item, prevItem) => {
        performance.mark("checked-item-item-changed");
        const prevCurrency =
          presets.value != null ? itemFilters.value.trade.currency : null;

        presets.value = createPresets(item, {
          league: leagues.selectedId.value!,
          collapseListings: widget.value.collapseListings,
          activateStockFilter: widget.value.activateStockFilter,
          searchStatRange: widget.value.searchStatRange,
          useEn:
            (AppConfig().language === "cmn-Hant" &&
              AppConfig().realm === "pc-ggg") ||
            AppConfig().preferredTradeSite === "www",
          currency:
            prevItem &&
            item.info.namespace === prevItem.info.namespace &&
            item.info.refName === prevItem.info.refName
              ? prevCurrency
              : widget.value.defaultCurrency,
          listingType: widget.value.listingType,
          defaultAllSelected: widget.value.defaultAllSelected,
          anySource: widget.value.anySource,
          realStats: widget.value.realStats,
        });

        if (
          (!props.advancedCheck && !widget.value.smartInitialSearch) ||
          (props.advancedCheck && !widget.value.lockedInitialSearch)
        ) {
          doSearch.value = false;
        } else {
          doSearch.value = !needsStats.value;
        }
        offerList.value = null;
        searchFailed.value = false;
        edited.value = false;
        if (needsStats.value) showStats.value = true;
        showOffers.value = !needsStats.value;

        tradeAPI.value = apiToSatisfySearch(
          props.item,
          itemStats.value,
          itemFilters.value,
        );

        if (tradeAPI.value === "bulk") {
          itemFilters.value.trade.listingType = "online";
        }
        performance.mark("checked-item-switch-item-end");
      },
      { immediate: true, deep: true },
    );

    watch(
      () => [props.item, doSearch.value],
      () => {
        if (doSearch.value === false) return;

        tradeAPI.value = apiToSatisfySearch(
          props.item,
          itemStats.value,
          itemFilters.value,
        );

        // NOTE: child `trade-xxx` component renders/receives props on nextTick
        nextTick(() => {
          if (tradeService.value) {
            tradeService.value.execSearch();
          }
        });
      },
      { deep: false, immediate: true },
    );

    watch(
      () => [props.item, doSearch.value, itemStats.value, itemFilters.value],
      (curr, prev) => {
        const cItem = curr[0];
        const pItem = prev[0];
        const cIntaracted = curr[1];
        const pIntaracted = prev[1];

        if (cItem === pItem && cIntaracted === pIntaracted) {
          edited.value = true;
        }
        if (cItem === pItem && cIntaracted === true && pIntaracted === true) {
          // force user to press Search button on change
          doSearch.value = false;
          offerList.value = null;
        }
      },
      { deep: true },
    );

    watch(
      () => itemFilters.value.anySource?.disabled,
      (disabled) => {
        if (disabled !== undefined) widget.value.anySource = !disabled;
      },
    );

    watch(
      () => [
        props.item,
        JSON.stringify([
          itemFilters.value.trade,
          itemFilters.value.anySource ?? null,
        ]),
      ],
      (curr, prev) => {
        const cItem = curr[0];
        const pItem = prev[0];
        const cTrade = curr[1];
        const pTrade = prev[1];

        if (cItem === pItem && cTrade !== pTrade) {
          nextTick(() => {
            doSearch.value = true;
          });
        }
      },
      { deep: false },
    );

    const noUniqueSelection = computed(() => {
      return !(
        props.item.rarity === ItemRarity.Unique &&
        props.item.isUnidentified &&
        props.item.info.unique == null
      );
    });

    const count = computed(() => {
      const found = offerList.value;
      const byMarket = marketPrice.value !== null && !edited.value;
      // Trade listings are priced per listing, everything else per piece.
      if (found && !found.perItem && !byMarket) return 1;
      return itemFilters.value.stackSize
        ? (props.item.stackSize?.value ?? 1)
        : 1;
    });
    const summary = computed(() => {
      const found = offerList.value;
      return summarize({
        market: marketPrice.value,
        offers: found && found.offers,
        count: count.value,
        searching: doSearch.value && !searchFailed.value,
        needsStats: needsStats.value,
        edited: edited.value,
        pricesLoading: initialLoading(),
      });
    });
    const look = computed(() => itemLook(props.item, offerList.value?.icon));

    function addToTotal() {
      if (summary.value.state !== "priced") return;
      runningTotal.add({
        name: look.value.name,
        icon: look.value.icon,
        count: count.value,
        value: summary.value.total,
        estimate: summary.value.estimate,
      });
    }

    function runSearch() {
      if (doSearch.value) tradeService.value?.execSearch();
      else doSearch.value = true;
    }

    function toggleOffers() {
      showOffers.value = !showOffers.value;
      if (showOffers.value) doSearch.value = true;
    }

    /** Seconds until the trade site allows the next search, which then starts by itself. */
    const wait = ref<number | null>(null);
    let countdown: ReturnType<typeof setInterval> | undefined;
    function stopWaiting() {
      clearInterval(countdown);
      wait.value = null;
    }
    function handleFailed(error: string | null) {
      stopWaiting();
      wait.value = waitTime(error);
      searchFailed.value = error !== null && wait.value === null;
      // The list holds the reason and the way to try again.
      if (searchFailed.value) showOffers.value = true;
      if (wait.value === null) return;
      countdown = setInterval(() => {
        wait.value! -= 1;
        if (wait.value! > 0) return;
        stopWaiting();
        runSearch();
      }, 1000);
    }
    watch(() => [props.item, doSearch.value], stopWaiting, { flush: "sync" });
    onUnmounted(stopWaiting);

    watch(
      () => itemFilters.value.itemEditorSelection,
      (val) => {
        ctx.emit("item-editor-selection", val);
      },
      { deep: true },
    );

    const { t } = useI18n();

    return {
      t,
      itemFilters,
      itemStats,
      doSearch,
      tradeAPI,
      tradeService,
      look,
      week,
      count,
      summary,
      showStats,
      showOffers,
      money,
      offerList,
      wait,
      handleFailed,
      selectedStats,
      listedStats,
      hasStats: computed(() => itemStats.value.length > 0),
      addToTotal,
      toggleOffers,
      runSearch,
      noUniqueSelection,
      presets: computed(() =>
        presets.value.presets.map((preset) => ({
          id: preset.id,
          active: preset.id === presets.value.active,
        })),
      ),
      selectPreset(id: string) {
        presets.value.active = id;
        widget.value.realStats = id === "filters.preset_base_item";
      },
      makeTradeLink() {
        return `https://${getTradeEndpoint()}/trade2/search/poe2/${itemFilters.value.trade.league}?q=${JSON.stringify(createTradeRequest(itemFilters.value, itemStats.value, props.item))}`;
      },
      showItemCheck: computed(() => widget.value.showItemCheck),
    };
  },
});
</script>

<style lang="postcss" module>
.card {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.pane {
  flex: 0 1 auto;
  min-height: 0;
  padding: 0.75rem;
  overflow-x: hidden;
  overflow-y: auto;
  background: #17120c;
}

.stats {
  flex-shrink: 0.5;
  padding: 0.5rem 0.75rem 0.375rem;
}

/* The cheapest few are enough next to the stats, the rest is a scroll away. */
.short {
  max-height: 11.5rem;
}
</style>
