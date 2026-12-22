<template>
  <span :class="$style.money"
    ><span v-if="about" :class="$style.about">~</span>{{ value.amount
    }}<img
      :src="CURRENCY_ICON[value.currency]"
      :alt="value.currency"
      :class="$style.icon"
  /></span>
</template>

<script setup lang="ts">
import { CURRENCY_ICON } from "../icons";
import type { DisplayValue } from "../pricing";

defineProps<{ value: DisplayValue; about?: boolean }>();
</script>

<style lang="postcss" module>
.money {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.about {
  margin-right: 0.06em;
  opacity: 0.7;
}

.icon {
  flex: none;
  width: 1.35em;
  max-width: none;
  height: 1.35em;
  margin-left: 0.14em;
  object-fit: contain;
}
</style>
