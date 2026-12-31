<template>
  <li :class="$style.row">
    <span :class="$style.art"><item-art :src="item.icon" /></span>
    <span :class="$style.words">
      <span
        :class="[$style.name, item.namespace === 'UNIQUE' && $style.unique]"
        >{{ item.label }}</span
      >
      <span v-if="item.elsewhere" :class="$style.note">{{
        t("ritual_alert.elsewhere")
      }}</span>
    </span>
    <money-text v-if="price" :class="$style.price" :value="price" about />
    <button
      v-if="watched || !item.elsewhere"
      type="button"
      :class="$style.act"
      :title="label"
      :aria-label="label"
      @click="emit('act')"
    >
      <i class="fas" :class="watched ? 'fa-times' : 'fa-plus'"></i>
    </button>
    <span v-else :class="$style.act"></span>
  </li>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import MoneyText from "../card/MoneyText.vue";
import ItemArt from "../ItemArt.vue";
import type { DisplayValue } from "../pricing";
import type { Watchable } from "./watch-list";

const props = defineProps<{
  item: Watchable;
  watched: boolean;
  price?: DisplayValue;
}>();
const emit = defineEmits<{ (e: "act"): void }>();
const { t } = useI18n();
const label = computed(() =>
  t(props.watched ? "ritual_alert.remove" : "ritual_alert.add", [
    props.item.label,
  ]),
);
</script>

<style lang="postcss" module>
.row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3rem;
  padding: 0.25rem 0;
}

.row + .row {
  @apply border-t border-gray-700;
}

.art {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 2.375rem;
}

.words {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.name {
  line-height: 1.25;
  @apply text-gray-100;
}

.unique {
  color: #e08a4a;
}

.note {
  font-size: 0.875rem;
  line-height: 1.25;
  @apply text-gray-500;
}

.price {
  @apply text-gray-200;
}

.act {
  flex: none;
  width: 2rem;
  height: 2rem;
  @apply rounded text-gray-400;
}

button.act:hover {
  @apply bg-gray-700 text-gray-100;
}

button.act:focus-visible {
  outline: 2px solid #e6bd5c;
}
</style>
