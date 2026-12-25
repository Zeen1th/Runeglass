<template>
  <img
    :src="failed === src ? NO_PICTURE : src"
    alt=""
    :class="[$style.art, tall && $style.tall]"
    @load="measure"
    @error="failed = src"
  />
</template>

<script setup lang="ts">
import { shallowRef } from "vue";
import { NO_PICTURE } from "./icons";

defineProps<{ src: string }>();

const failed = shallowRef("");

/** Staves and swords are a thin line in a small square, so they lie across it instead. */
const tall = shallowRef(false);
function measure({ target }: Event) {
  const { naturalWidth, naturalHeight } = target as HTMLImageElement;
  tall.value = naturalHeight > naturalWidth * 1.4;
}
</script>

<style lang="postcss" module>
.art {
  width: 100%;
  max-width: none;
  height: 100%;
  object-fit: contain;
  filter: brightness(1.25);
}

.tall {
  transform: rotate(24deg) scale(1.12);
}
</style>
