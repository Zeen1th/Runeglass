<template>
  <div class="flex max-w-md flex-col gap-6 p-2">
    <div class="flex flex-col gap-2">
      <ui-toggle v-model="enabled" :class="$style.switch">{{
        t("ritual_alert.enable")
      }}</ui-toggle>
      <p class="leading-snug text-gray-500">{{ t("ritual_alert.how") }}</p>
      <div class="flex items-center gap-4">
        <ui-checkbox v-model="sound">{{ t("ritual_alert.sound") }}</ui-checkbox>
        <button type="button" :class="$style.try" @click="chime">
          <i class="fas fa-volume-up"></i> {{ t("ritual_alert.try_sound") }}
        </button>
      </div>
    </div>

    <section>
      <h3>{{ t("ritual_alert.watching") }}</h3>
      <ul v-if="watched.length">
        <watch-row
          v-for="item of watched"
          :key="itemKey(item)"
          :item="item"
          watched
          :price="price(item)"
          @act="remove(item)"
        />
      </ul>
      <p v-else class="mt-1 text-gray-500">{{ t("ritual_alert.nothing") }}</p>
    </section>

    <section>
      <h3 id="ritual-add">{{ t("ritual_alert.add_title") }}</h3>
      <input
        v-model="search"
        type="search"
        aria-labelledby="ritual-add"
        :class="$style.search"
        :placeholder="t('ritual_alert.search')"
        spellcheck="false"
      />
      <p v-if="!search.trim()" :class="$style.hint">
        {{ t("ritual_alert.suggested") }}
      </p>
      <p v-else-if="!offered.length" :class="$style.hint">
        {{
          search.trim().length < 2
            ? t("ritual_alert.keep_typing")
            : t("ritual_alert.not_found")
        }}
      </p>
      <ul>
        <watch-row
          v-for="item of offered"
          :key="itemKey(item)"
          :item="item"
          :watched="isWatched(item)"
          :price="price(item)"
          @act="isWatched(item) ? remove(item) : add(item)"
        />
      </ul>
      <p v-if="search.trim() && offered.length" :class="$style.hint">
        {{ t("ritual_alert.not_all") }}
      </p>
    </section>
  </div>
</template>

<script lang="ts">
export default {
  name: "ritual_alert.name",
};
</script>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { usePoeninja } from "@/web/background/Prices";
import {
  configModelValue,
  configProp,
  findWidget,
} from "@/web/settings/utils.js";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import { formatValue } from "../pricing";
import { useMarket } from "../useMarket";
import { chime } from "./chime";
import WatchRow from "./WatchRow.vue";
import {
  findWatchable,
  itemKey,
  marketValue,
  searchWatchable,
  SUGGESTED,
  type WatchedItem,
} from "./watch-list";
import { RITUAL_ALERT, type RitualAlertWidget } from "./widget";

const props = defineProps(configProp());
const { t } = useI18n();
const { market, touch } = useMarket();
const { xchgRateCurrency } = usePoeninja();
touch();

const widget = () => findWidget<RitualAlertWidget>(RITUAL_ALERT, props.config)!;
const enabled = configModelValue(widget, "enabled");
const sound = configModelValue(widget, "sound");

const watched = computed(() =>
  widget().items.flatMap((item) => findWatchable(item) ?? []),
);
const isWatched = (item: WatchedItem) =>
  widget().items.some((other) => itemKey(other) === itemKey(item));
function add({ namespace, name }: WatchedItem) {
  widget().items = [...widget().items, { namespace, name }];
}
function remove(item: WatchedItem) {
  widget().items = widget().items.filter(
    (other) => itemKey(other) !== itemKey(item),
  );
}

const search = shallowRef("");
const offered = computed(() =>
  search.value.trim()
    ? searchWatchable(search.value)
    : SUGGESTED.filter((item) => !isWatched(item)).flatMap(
        (item) => findWatchable(item) ?? [],
      ),
);

function price(item: WatchedItem) {
  const value = marketValue(item, market.value);
  if (value === undefined || !market.value) return undefined;
  const currency = xchgRateCurrency.value?.id === "chaos" ? "chaos" : "exalted";
  return formatValue(value, market.value, currency);
}
</script>

<style lang="postcss" module>
.switch {
  font-size: 1.125rem;
  @apply text-gray-100;
}

.try {
  @apply rounded px-2 py-1 text-gray-400;

  &:hover {
    @apply bg-gray-700 text-gray-100;
  }
}

.search {
  width: 100%;
  margin-top: 0.5rem;
  padding: 0.375rem 0.625rem;
  @apply rounded bg-gray-900 text-gray-100;

  &::placeholder {
    @apply text-gray-500;
  }

  &:focus-visible {
    outline: 1px solid #e6bd5c;
  }
}

.hint {
  margin-top: 0.625rem;
  line-height: 1.375;
  @apply text-gray-500;
}
</style>
