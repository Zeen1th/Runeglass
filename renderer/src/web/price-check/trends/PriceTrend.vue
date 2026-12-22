<template>
  <item-quick-price
    v-if="priceData && isValuableBasetype"
    class="mb-2 text-base"
    :price="priceData.price"
    :item-img="item.info.icon"
    :item-base="item.info"
  >
    <template #item>
      <span class="text-gray-400">{{ t(":base_item") }}</span>
    </template>
  </item-quick-price>
  <button
    v-if="priceData && showsVolume"
    :class="$style.trend"
    title="poe.ninja"
    @click="openNinja"
  >
    <span v-if="priceData.volume && showsVolume" class="flex items-center">
      <span class="mr-2 text-gray-500">{{ t("price_card.traded") }}</span>
      <template v-if="volumeSetting !== 'item'">
        {{ priceData.volume.primaryVolumePerHour }}
        <core-currency-img
          :currency="priceData.volume.currency"
          class="h-5 w-5"
        />
      </template>
      <template v-else>
        {{ priceData.volume.itemsPerHour }}
        <ui-item-img :icon="item.info.icon" class="h-5 w-5" overflow-hidden />
      </template>
      <span class="text-gray-500">/hr</span>
    </span>
  </button>
</template>

<script lang="ts">
import { defineComponent, PropType, computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import {
  CurrencyValue,
  displayRounding,
  usePoeninja,
} from "@/web/background/Prices";
import { isValuableBasetype, getDetailsId } from "./getDetailsId";
import ItemQuickPrice from "@/web/ui/ItemQuickPrice.vue";
import { ParsedItem } from "@/parser";
import { ItemFilters } from "../filters/interfaces";
import { AppConfig } from "@/web/Config";
import { PriceCheckWidget } from "@/web/overlay/interfaces";
import UiItemImg from "@/web/ui/UiItemImg.vue";
import CoreCurrencyImg from "@/web/ui/CoreCurrencyImg.vue";

export default defineComponent({
  components: {
    ItemQuickPrice,
    UiItemImg,
    CoreCurrencyImg,
  },
  props: {
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    filters: {
      type: Object as PropType<ItemFilters>,
      required: true,
    },
  },
  setup(props) {
    const { t } = useI18nNs("trade_result");
    const { findPriceByQuery, autoCurrency } = usePoeninja();

    const volumeSetting = computed(
      () => AppConfig<PriceCheckWidget>("price-check")!.currencyVolume,
    );

    const priceData = computed(() => {
      const detailsId = getDetailsId(props.item);
      const entry = detailsId && findPriceByQuery(detailsId);
      if (!entry) return;
      const price = autoCurrency(
        entry.primaryValue,
        props.item.info.refName === "Divine Orb",
      );

      const data: {
        price: CurrencyValue;
        url: string;
        volume?: {
          currency: string;
          primaryVolumePerHour: string;
          itemsPerHour: string;
          highestVolumeCurrency: string;
        };
      } = {
        price,
        url: entry.url,
      };

      if ("volumePrimaryValue" in entry) {
        const perHour = autoCurrency(entry.volumePrimaryValue);

        const itemsPerHour =
          perHour!.min /
          (perHour!.currency === "div" ? entry.primaryValue : price.min);

        data.volume = {
          currency: perHour!.currency,
          primaryVolumePerHour: displayRounding(perHour!.min),
          itemsPerHour: displayRounding(itemsPerHour!, false, true),
          highestVolumeCurrency: entry.maxVolumeCurrency,
        };
      }

      return data;
    });

    return {
      t,
      priceData,
      openNinja() {
        window.open(priceData.value!.url);
      },
      isValuableBasetype: computed(() => {
        return isValuableBasetype(props.item);
      }),
      showsVolume: computed(
        () => priceData.value?.volume && volumeSetting.value !== "none",
      ),
      volumeSetting,
    };
  },
});
</script>

<style lang="postcss" module>
.trend {
  display: flex;
  align-items: center;
  width: 100%;
  height: 1.75rem;
  margin-bottom: 0.5rem;
  gap: 0.5rem;
  padding: 0 0.5rem;
  font-size: 0.875rem;
  white-space: nowrap;

  &:hover {
    @apply bg-gray-800;
  }
}
</style>
