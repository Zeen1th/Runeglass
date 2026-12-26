<template>
  <div :class="$style['filter']">
    <div v-if="showSourceInfo" :class="$style['mods']">
      <div class="py-1 pl-5" v-for="(source, idx) of filter.sources" :key="idx">
        <source-info :source="source" :filter="filter" />
      </div>
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-start gap-x-1.5">
        <button :class="$style.stat" @click="toggleFilter" type="button">
          <i
            :class="[
              $style.check,
              isDisabled ? 'far fa-square' : 'fas fa-check-square',
              isDisabled && $style.off,
            ]"
          ></i>
          <span :class="[$style.text, isDisabled && $style.off]"
            ><item-modifier-text
              :text="showShortText ? shortText : text"
              :roll="roll?.value" /><span
              v-if="showTag && !showParts"
              :class="[$style.tag, $style[`tag-${tag}`]]"
              >{{ t(`filters.tag_${tag.replace("-", "_")}`)
              }}{{
                filter.sources.length > 1 ? ` x ${filter.sources.length}` : null
              }}</span
            ><filter-modifier-tiers
              v-if="!showParts"
              :filter="filter"
              :item="item"
          /></span>
        </button>
        <ui-popover
          v-if="isHidden"
          tag-name="div"
          class="flex self-center"
          placement="right-start"
          boundary="#price-card"
        >
          <template #target>
            <i
              class="fas fa-eye-slash cursor-pointer text-xs text-gray-600"
            ></i>
          </template>
          <template #content>
            <div style="max-width: 18.5rem">{{ hiddenReason }}</div>
          </template>
        </ui-popover>
        <img
          v-if="showAugmentNotice"
          :src="
            showAugmentNotice === '%NOT_FOUND%'
              ? '/images/404.png'
              : showAugmentNotice
          "
          class="h-5 w-5 shrink-0"
        />
        <span v-if="showQ20Notice" :class="$style.quality">{{
          t("item.prop_quality", [calcQuality])
        }}</span>
        <label
          v-if="showInputs"
          :class="[$style.bound, isDisabled && $style.off]"
          :title="rollRange"
          ><span class="font-sans">{{ boundSign }}</span
          ><input
            :aria-label="t(bound)"
            :min="roll?.bounds?.min"
            :max="roll?.bounds?.max"
            :step="changeStep"
            type="number"
            v-model.number="boundValue"
            @focus="inputFocus"
            @mousedown.right.prevent="clearInput"
            @mousewheel.stop
        /></label>
      </div>
      <filter-modifier-parts v-if="showParts" :filter="filter" />
      <filter-modifier-item-has-empty
        class="pl-5 pt-1"
        :filter="filter"
        v-if="tradeId === 'item.has_empty_modifier'"
      />
      <filter-modifier-item-is-elemental
        class="pl-5 pt-1"
        :filter="filter"
        v-if="tradeId === 'item.elemental_dps'"
      />
    </div>
    <modifier-anointment :filter="filter" v-if="filter.oils" />
  </div>
</template>

<script lang="ts">
import { defineComponent, PropType, computed, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import UiPopover from "@/web/ui/Popover.vue";
import ItemModifierText from "../../ui/ItemModifierText.vue";
import ModifierAnointment from "./FilterModifierAnointment.vue";
import FilterModifierItemHasEmpty from "./FilterModifierItemHasEmpty.vue";
import FilterModifierTiers from "./FilterModifierTiers.vue";
import FilterModifierParts from "./FilterModifierParts.vue";
import {
  ItemCategory,
  itemIsModifiable,
  ItemRarity,
  ParsedItem,
} from "@/parser";
import { FilterTag, StatFilter, INTERNAL_TRADE_IDS } from "./interfaces";
import SourceInfo from "./SourceInfo.vue";
import FilterModifierItemIsElemental from "./FilterModifierItemIsElemental.vue";
import { CLIENT_STRINGS as _$ } from "@/assets/data";

const AFFIX_TAGS = new Set([
  FilterTag.Explicit,
  FilterTag.Desecrated,
  FilterTag.Fractured,
  FilterTag.Crafted,
]);

export default defineComponent({
  components: {
    ItemModifierText,
    ModifierAnointment,
    FilterModifierItemHasEmpty,
    FilterModifierTiers,
    FilterModifierParts,
    SourceInfo,
    UiPopover,
    FilterModifierItemIsElemental,
  },
  emits: ["submit"],
  props: {
    filter: {
      type: Object as PropType<StatFilter>,
      required: true,
    },
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    showSources: {
      type: Boolean,
      required: true,
    },
  },
  setup(props, ctx) {
    const showTag = computed(
      () =>
        props.filter.tag !== FilterTag.Property &&
        props.filter.tag !== FilterTag.Explicit &&
        props.filter.tradeId[0] !== "item.has_empty_modifier" &&
        props.item.info.refName !== "Chronicle of Atzoatl" &&
        props.item.info.refName !== "Mirrored Tablet" &&
        props.item.info.refName !== "Filled Coffin" &&
        !(
          props.item.rarity === ItemRarity.Unique &&
          props.filter.tag === FilterTag.Pseudo
        ),
    );

    const showAugmentNotice = computed(() => {
      if (props.filter.editorAdded) {
        return props.filter.editorAdded.icon;
      }
      return false;
    });

    const showQ20Notice = computed(() => {
      return (
        [
          "item.armour",
          "item.evasion_rating",
          "item.energy_shield",
          "item.total_dps",
          "item.physical_dps",
        ].includes(props.filter.tradeId[0]) && itemIsModifiable(props.item)
      );
    });

    const calcQuality = computed(() => Math.max(20, props.item.quality || 0));

    /**
     * The end of the roll that matters: at least this much, or at most for stats that are better low.
     * Kept from when the stat was first shown, so clearing the box does not turn it around.
     */
    const bound = computed<"min" | "max">(() => {
      const { roll } = props.filter;
      return roll && roll.min === undefined && roll.max !== undefined
        ? "max"
        : "min";
    });
    const isExact = computed(() => {
      const { roll } = props.filter;
      return typeof roll?.max === "number" && typeof roll.min === "number";
    });
    const boundValue = computed<number | "">({
      get: () => props.filter.roll![bound.value] ?? "",
      set(value) {
        const roll = props.filter.roll!;
        if (isExact.value) roll.max = value;
        roll[bound.value] = value;
      },
    });

    function inputFocus(e: FocusEvent) {
      const target = e.target as HTMLInputElement;
      if (target.value === "") {
        boundValue.value = props.filter.roll!.default[bound.value];
      }
      nextTick(() => target.select());
      props.filter.disabled = false;
    }

    function clearInput(e: MouseEvent) {
      boundValue.value = "";
      (e.target as HTMLInputElement).focus();
    }

    function toggleFilter(e: MouseEvent) {
      if (e.detail === 0) {
        ctx.emit("submit");
      } else {
        props.filter.disabled = !props.filter.disabled;
      }
    }

    const text = computed(() => {
      if (
        !(INTERNAL_TRADE_IDS as readonly string[]).includes(
          props.filter.tradeId[0],
        )
      ) {
        return props.filter.text;
      } else {
        return t(props.filter.tradeId[0], ["#", "#"]);
      }
    });

    const { t } = useI18n();

    return {
      t,
      showTag,
      showAugmentNotice,
      showQ20Notice,
      calcQuality,
      showParts: computed(() => {
        const { tag, roll, sources, statRef } = props.filter;
        if (!AFFIX_TAGS.has(tag) || !roll || !sources.length) return false;
        const isShare = props.item.statsByType.some(
          (calc) =>
            calc.stat.ref === statRef &&
            calc.sources.length > sources.length &&
            calc.sources.some((s) => s.modifier === sources[0].modifier),
        );
        return sources.length > 1 || isShare;
      }),
      bound,
      boundSign: computed(() =>
        isExact.value ? "=" : bound.value === "min" ? "\u2265" : "\u2264",
      ),
      boundValue,
      rollRange: computed(() => {
        const bounds = props.filter.roll?.bounds;
        return bounds && `${bounds.min}\u2013${bounds.max}`;
      }),
      tag: computed(() => props.filter.tag),
      // TODO: change
      changeStep: computed(() => (props.filter.roll!.dp ? 0.01 : 1)),
      showInputs: computed(
        () => props.filter.roll != null && !props.filter.oils,
      ),
      isDisabled: computed(() => props.filter.disabled),
      shortText: computed(() => {
        if (
          props.item.category === ItemCategory.Jewel &&
          props.item.info.refName.startsWith("Time-Lost")
        ) {
          const raw = text.value;
          const templates = [
            _$.TIMELESS_SMALL_PASSIVES,
            _$.TIMELESS_NOTABLE_PASSIVES,
          ];
          for (const template of templates) {
            const escaped = template.replace("{0}", "(.*)");
            const regex = new RegExp("^" + escaped + "$");
            const match = raw.match(regex);
            if (match) return match[1];
          }
        } else if (text.value.startsWith(_$.GRANTS_SKILL)) {
          return text.value.slice(_$.GRANTS_SKILL.length);
        }
        return text.value;
      }),
      text,
      roll: computed(() => props.filter.roll),
      isHidden: computed(() => props.filter.hidden != null),
      hiddenReason: computed(() => t(props.filter.hidden!)),
      showSourceInfo: computed(
        () =>
          props.showSources &&
          props.filter.sources.length &&
          (props.filter.option == null ||
            (props.filter.tradeId &&
              props.filter.tradeId.length > 0 &&
              props.filter.tradeId[0] === "item.elemental_dps")) &&
          (props.filter.tag === FilterTag.Pseudo ||
            props.filter.sources.length >= 2 ||
            props.filter.sources[0].modifier.info.name != null ||
            props.filter.sources[0].modifier.info.tier != null ||
            props.filter.sources[0].modifier.info.rank != null),
      ),
      inputFocus,
      clearInput,
      toggleFilter,
      showShortText: computed(
        () =>
          (props.item.category === ItemCategory.Jewel &&
            props.item.info.refName.startsWith("Time-Lost")) ||
          text.value.startsWith(_$.GRANTS_SKILL),
      ),
      tradeId: computed(() => {
        if (props.filter.tradeId.length > 0) {
          return props.filter.tradeId[0];
        }
      }),
    };
  },
});
</script>

<style lang="postcss" module>
.filter {
  position: relative;
  display: flex;
  padding: 0.1875rem 0;
}

.stat {
  display: flex;
  flex: 1;
  align-items: baseline;
  min-width: 0;
  text-align: left;

  &:hover .check {
    color: #f8efdc;
  }
}

.check {
  flex: none;
  width: 1.25rem;
  color: #e6bd5c;

  &.off {
    color: #8d8069;
  }
}

.text {
  font-size: 0.875rem;
  line-height: 1.1875rem;
  overflow-wrap: anywhere;
}

.text.off,
.bound.off {
  opacity: 0.55;
}

.bound {
  display: flex;
  flex: none;
  align-items: center;
  width: 3.5rem;
  height: 1.1875rem;
  padding-left: 0.3125rem;
  font-size: 0.875rem;
  color: #8d8069;
  background: #0f0c08;

  input {
    width: 100%;
    min-width: 0;
    padding-right: 0.3125rem;
    text-align: right;
    color: #f8efdc;
    background: transparent;
  }
  &:hover {
    box-shadow: inset 0 0 0 1px #4c4231;
  }
  &:focus-within {
    box-shadow: inset 0 0 0 1px #e6bd5c;
  }
}

.quality {
  flex: none;
  font-size: 0.75rem;
  line-height: 1.1875rem;
  color: #8d8069;
}

.mods {
  @apply border-b-4 border-gray-500;
  background: linear-gradient(
    to bottom,
    theme("colors.gray.800"),
    theme("colors.gray.900")
  );
  @apply -mx-4 px-4;
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  pointer-events: none;
  z-index: 10;
}

.filter:not(:hover) > .mods {
  display: none;
}

.tag {
  margin-left: 0.375rem;
  font-size: 0.75rem;
  text-transform: lowercase;
  white-space: nowrap;
  color: #8d8069;
}
.tag-fractured {
  color: #d3b265;
}
.tag-desecrated {
  color: #8fb573;
}
.tag-crafted,
.tag-rune,
.tag-added-rune,
.tag-synthesised {
  color: #86a8d8;
}
.tag-enchant {
  color: #b99be0;
}
.tag-corrupted,
.tag-mutated {
  color: #d9705e;
}
.tag-variant {
  color: #d3b265;
}
.tag-not {
  color: #dd8145;
}
</style>
