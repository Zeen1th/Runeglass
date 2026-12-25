<template>
  <div :class="$style.card">
    <price-head
      :icon="reward.typical?.icon"
      :name="reward.name"
      :tone="reward.typical ? 'unique' : 'currency'"
      :count="count"
      :summary="summary"
      :wait="null"
      :is-divine="false"
      :none="t('price_card.no_market')"
      @add="add"
    />
    <div v-if="reward.typical" :class="$style.examples">
      <template v-for="example of examples" :key="example.label">
        <span :class="$style.slot"
          ><item-art
            v-if="example.unique.icon"
            :key="example.unique.icon"
            :src="example.unique.icon"
        /></span>
        <div class="min-w-0">
          <div :class="$style.label">{{ example.label }}</div>
          <div :class="$style.name" :title="example.unique.name">
            {{ example.unique.name }}
          </div>
        </div>
        <money-text :value="money.show(example.unique.value)" />
      </template>
    </div>
    <total-strip />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { NO_PICTURE } from "../icons";
import ItemArt from "../ItemArt.vue";
import type { OpenReward } from "../row-item";
import MoneyText from "./MoneyText.vue";
import type { Summary } from "./offers";
import PriceHead from "./PriceHead.vue";
import { runningTotal } from "./total";
import TotalStrip from "./TotalStrip.vue";
import { useMoney } from "./useMoney";

const props = defineProps<{ reward: OpenReward }>();
const { t } = useI18n();
const money = useMoney();

const count = computed(() => props.reward.known?.count ?? 1);
const summary = computed<Summary>(() => {
  const { typical, known } = props.reward;
  const each = known?.each ?? typical?.value;
  if (each === undefined) return { state: "none" };
  return {
    state: "priced",
    each,
    total: each * count.value,
    estimate: !known,
    few: false,
  };
});

const examples = computed(() => {
  const { typical, best } = props.reward;
  return [
    ...(typical ? [{ label: t("price_card.usually"), unique: typical }] : []),
    ...(best && best.name !== typical?.name
      ? [{ label: t("price_card.at_best"), unique: best }]
      : []),
  ];
});

function add() {
  if (summary.value.state !== "priced") return;
  runningTotal.add({
    name: props.reward.name,
    icon: props.reward.typical?.icon ?? NO_PICTURE,
    count: count.value,
    value: summary.value.total,
    estimate: summary.value.estimate,
  });
}
</script>

<style lang="postcss" module>
.card {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.examples {
  display: grid;
  grid-template-columns: 2.25rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem 0.625rem;
  padding: 0.625rem 0.75rem;
  font-size: 0.9375rem;
  color: #f8efdc;
  background: #17120c;
}

.slot {
  width: 2.25rem;
  height: 2.25rem;
  padding: 0.125rem;
  overflow: hidden;
  background: #0b0a0d;
}

.label {
  font-size: 0.8125rem;
  line-height: 1.2;
  color: #b3a58a;
}

.name {
  overflow: hidden;
  line-height: 1.25;
  color: #dd8145;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
