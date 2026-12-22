<template>
  <button
    :class="[$style.row, open && $style.open]"
    :aria-expanded="open"
    @click="emit('toggle')"
  >
    <span :class="$style.content"><slot /></span>
    <i class="fas fa-chevron-down" :class="$style.arrow" />
  </button>
</template>

<script setup lang="ts">
defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "toggle"): void }>();
</script>

<style lang="postcss" module>
.row {
  display: flex;
  flex: none;
  align-items: center;
  width: 100%;
  height: 2.125rem;
  padding: 0 0.875rem 0 0.75rem;
  font-size: 0.9375rem;
  color: #c4b496;
  border-top: 1px solid #342c20;

  &:hover {
    color: #f8efdc;
    background: #2a2319;
  }
  &:focus-visible {
    outline: 2px solid #e6bd5c;
    outline-offset: -2px;
  }
}

.content {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.arrow {
  flex: none;
  margin-left: 0.75rem;
  font-size: 0.625rem;
  color: #8d8069;
  transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.open .arrow {
  transform: rotate(180deg);
}
</style>
