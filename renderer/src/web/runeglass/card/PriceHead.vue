<template>
  <div :class="[$style.head, !icon && $style.plain]" data-card-handle>
    <div v-if="icon" :class="$style.slot">
      <img
        :src="failed === icon ? NO_PICTURE : icon"
        alt=""
        @error="failed = icon"
      />
    </div>
    <div :class="$style.body">
      <div :class="[$style.name, $style[tone]]" :title="name">{{ name }}</div>
      <div v-if="summary.state === 'priced'" :class="$style.price">
        <money-text :value="showEach(summary)" :about="summary.estimate" />
        <span v-if="count > 1" :class="$style.stack"
          ><span><span class="font-sans">×</span>{{ count }}</span> =
          <money-text :value="money.show(summary.total)"
        /></span>
        <span v-else-if="summary.few" :class="$style.stack">{{
          t("price_card.few")
        }}</span>
      </div>
      <div
        v-else-if="summary.state === 'loading'"
        :class="$style.loading"
        role="status"
      >
        <span v-if="wait !== null">{{ t("price_card.limit", [wait]) }}</span>
        <span v-else-if="slow">{{ t("price_card.waiting") }}</span>
        <span
          v-else
          :class="$style.bar"
          :aria-label="t('price_card.loading')"
        />
      </div>
      <button
        v-else-if="summary.state === 'changed'"
        :class="$style.search"
        @click="emit('search')"
      >
        {{ t("Search") }}
      </button>
      <div v-else :class="$style.note">
        {{
          summary.state === "none"
            ? (none ?? t("price_card.none"))
            : t("price_card.choose_stats")
        }}
      </div>
    </div>
    <button
      v-if="summary.state === 'priced'"
      :class="$style.add"
      :title="t('price_card.add')"
      :aria-label="t('price_card.add')"
      @click="emit('add')"
    >
      <i class="fas fa-plus" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { NO_PICTURE } from "../icons";
import { onUnmounted, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { DisplayValue } from "../pricing";
import type { Summary } from "./offers";
import MoneyText from "./MoneyText.vue";
import { useMoney } from "./useMoney";

const failed = shallowRef<string>();
const props = defineProps<{
  icon?: string;
  name: string;
  tone: "normal" | "magic" | "rare" | "unique" | "currency" | "gem";
  count: number;
  summary: Summary;
  /** Seconds left until the trade site allows another search. */
  wait: number | null;
  /** One divine shown in divines would say nothing. */
  isDivine: boolean;
  /** What to say when there is no price, if not that none are for sale. */
  none?: string;
}>();
const emit = defineEmits<{ (e: "add" | "search"): void }>();
const { t } = useI18n();
const money = useMoney();

function showEach({
  each,
  estimate,
}: {
  each: number;
  estimate: boolean;
}): DisplayValue {
  if (props.isDivine && money.rate.value) {
    return {
      amount: String(Math.round(each * money.rate.value)),
      currency: money.currency.value,
    };
  }
  return estimate ? money.show(each) : money.showEach(each);
}

/** The trade site makes searches queue when there were many, so say what the wait is for. */
const slow = shallowRef(false);
let timer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => [props.summary.state, props.name],
  ([state]) => {
    clearTimeout(timer);
    slow.value = false;
    if (state === "loading")
      timer = setTimeout(() => (slow.value = true), 2500);
  },
  { immediate: true },
);
onUnmounted(() => clearTimeout(timer));
</script>

<style lang="postcss" module>
.head {
  display: grid;
  grid-template-columns: 4rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.625rem 0.5rem 0.5rem;
}

.plain {
  grid-template-columns: minmax(0, 1fr) auto;
  padding-left: 0.875rem;
}

.slot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 4rem;
  height: 4rem;
  padding: 0.25rem;
  background: #0b0a0d;
  box-shadow: inset 0 0 0 1px #3a3226;

  img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
}

.name {
  overflow: hidden;
  font-size: 0.9375rem;
  line-height: 1.2;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.normal {
  color: #d2cbc0;
}
.magic {
  color: #9a9aff;
}
.rare {
  color: #f5ee7c;
}
.unique {
  color: #dd8145;
}
.currency {
  color: #c4b496;
}
.gem {
  color: #35c4b4;
}

.price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.75rem;
  min-height: 2.25rem;
  font-size: 1.75rem;
  font-weight: bold;
  line-height: 2.25rem;
  color: #f8efdc;
}

.stack {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
  font-size: 0.9375rem;
  font-weight: normal;
  line-height: 1.25rem;
  white-space: nowrap;
  color: #b3a58a;
}

.note,
.loading {
  display: flex;
  align-items: center;
  height: 2.25rem;
  font-size: 0.9375rem;
  color: #b3a58a;
}

.bar {
  width: 5.5rem;
  height: 1.25rem;
  background: #3a3226;
  animation: wait 900ms ease-in-out infinite alternate;
}

.search {
  height: 1.875rem;
  margin: 0.1875rem 0;
  padding: 0 0.875rem;
  font-size: 0.9375rem;
  color: #17120c;
  background: #e6bd5c;

  &:hover {
    background: #f2cf7a;
  }
}

.add {
  width: 2.25rem;
  height: 2.25rem;
  color: #c4b496;
  box-shadow: inset 0 0 0 1px #4c4231;

  &:hover {
    color: #17120c;
    background: #e6bd5c;
    box-shadow: none;
  }
  &:active {
    background: #cfa545;
  }
}

.search:focus-visible,
.add:focus-visible {
  outline: 2px solid #f8efdc;
  outline-offset: 1px;
}

@keyframes wait {
  to {
    background: #594d39;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar {
    animation: none;
  }
}
</style>
