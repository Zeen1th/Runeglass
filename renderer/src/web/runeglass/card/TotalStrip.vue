<template>
  <div :class="$style.strip">
    <template v-if="entries.length">
      <div :class="$style.items">
        <button
          v-for="entry in entries"
          :key="entry.id"
          :class="$style.item"
          :title="t('price_card.remove', [entry.name])"
          :aria-label="t('price_card.remove', [entry.name])"
          @click="total.remove(entry.id)"
        >
          <item-art :src="entry.icon" />
          <span v-if="entry.count > 1" :class="$style.count">{{
            entry.count
          }}</span>
        </button>
      </div>
      <div :class="$style.sum">
        <money-text :value="money.show(sum)" :about="estimate" />
        <button
          :class="$style.clear"
          :title="t('price_card.clear')"
          :aria-label="t('price_card.clear')"
          @click="total.clear()"
        >
          <i class="fas fa-trash-alt" />
        </button>
      </div>
    </template>
    <div v-else-if="money.rate.value" :class="$style.rate">
      <money-text :value="{ amount: '1', currency: 'div' }" />
      <span class="font-sans">=</span>
      <money-text
        :value="{
          amount: String(Math.round(money.rate.value)),
          currency: money.currency.value,
        }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import ItemArt from "../ItemArt.vue";
import MoneyText from "./MoneyText.vue";
import { runningTotal as total } from "./total";
import { useMoney } from "./useMoney";

const { t } = useI18n();
const money = useMoney();
const { entries, sum, estimate } = total;
</script>

<style lang="postcss" module>
.strip {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 2.125rem;
  padding: 0.25rem 0.625rem 0.25rem 0.5rem;
  color: #a3967d;
  background: #110d09;

  &:empty {
    display: none;
  }
}

.rate {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding-left: 0.25rem;
  font-size: 0.875rem;
}

.items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  min-width: 0;
  max-height: 9rem;
  overflow-y: auto;
}

.item {
  position: relative;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0.125rem;
  background: #0b0a0d;
  box-shadow: inset 0 0 0 1px #3a3226;

  overflow: hidden;

  &:hover {
    box-shadow: inset 0 0 0 1px #c9604a;
  }
  &:hover img {
    opacity: 0.45;
  }
  &:focus-visible {
    outline: 2px solid #e6bd5c;
  }
}

.count {
  position: absolute;
  top: 0;
  left: 0.1875rem;
  font-size: 0.8125rem;
  line-height: 1.1;
  color: #f8efdc;
  text-shadow:
    0 0 2px #000,
    0 1px 2px #000;
}

.sum {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.375rem;
  font-size: 1.25rem;
  font-weight: bold;
  color: #e6bd5c;
}

.clear {
  width: 1.75rem;
  height: 1.75rem;
  font-size: 0.75rem;
  color: #a3967d;

  &:hover {
    color: #ef8d78;
  }
  &:focus-visible {
    outline: 2px solid #e6bd5c;
  }
}
</style>
