<template>
  <div :class="[$style.parts, filter.disabled && $style.off]">
    <template v-for="(part, idx) of parts" :key="idx"
      ><span v-if="idx">+</span
      ><span :class="$style.part"
        ><b v-if="parts.length > 1">{{ part.value }}</b
        ><span v-if="part.special" :class="$style[part.special]">{{
          t(`filters.tag_${part.special}`)
        }}</span
        ><span>{{ part.slot }}</span
        ><span v-if="part.tier" :class="$style.tier"
          >T{{ part.tier }}</span
        ></span
      ></template
    >
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { ModifierType } from "@/parser/modifiers";
import type { StatFilter } from "./interfaces";

/** The affixes an added-up stat is made of. Each takes a prefix or suffix of its own. */
const props = defineProps<{ filter: StatFilter }>();
const { t } = useI18n();

const parts = computed(() =>
  props.filter.sources.map(({ modifier: { info }, contributes }) => ({
    value: Math.abs(Math.round((contributes?.value ?? 0) * 100) / 100),
    special:
      info.type === ModifierType.Desecrated ||
      info.type === ModifierType.Fractured ||
      info.type === ModifierType.Crafted
        ? info.type
        : undefined,
    slot:
      info.generation === "prefix" || info.generation === "suffix"
        ? t(`filters.slot_${info.generation}`)
        : "",
    tier: info.tier,
  })),
);
</script>

<style lang="postcss" module>
.parts {
  display: flex;
  flex-wrap: wrap;
  column-gap: 0.3125rem;
  padding-left: 1.25rem;
  font-size: 0.75rem;
  line-height: 1.0625rem;
  color: #a39579;

  b {
    font-weight: 600;
    color: #d8ccb4;
  }
}

.part {
  display: flex;
  gap: 0.25rem;
}

.off {
  opacity: 0.55;
}

.desecrated,
.fractured,
.crafted {
  text-transform: lowercase;
}
.desecrated {
  color: #8fb573;
}
.fractured {
  color: #d3b265;
}
.crafted {
  color: #86a8d8;
}

.tier {
  color: #e6bd5c;
}
</style>
