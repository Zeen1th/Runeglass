<template>
  <div class="flex h-full flex-col items-center gap-6 p-2 text-center">
    <div class="mt-4 flex flex-col items-center">
      <img class="mb-3 h-20 w-20" src="/icon.png" alt="" />
      <p class="text-base">Runeglass</p>
      <p class="text-gray-500">{{ t("app.version", [version]) }}</p>
    </div>
    <update-status />
    <p class="max-w-sm leading-snug text-gray-400">
      <i18n-t keypath="about.based_on">
        <a
          class="border-b"
          href="https://github.com/Kvan7/Exiled-Exchange-2"
          target="_blank"
          >Exiled Exchange 2</a
        >
        <a
          class="border-b"
          href="https://github.com/SnosMe/awakened-poe-trade"
          target="_blank"
          >Awakened PoE Trade</a
        >
        <a class="border-b" href="https://poe.ninja" target="_blank"
          >poe.ninja</a
        >
      </i18n-t>
    </p>
    <p class="max-w-sm leading-snug text-gray-500">
      {{ t("about.not_affiliated") }}
    </p>
  </div>
</template>

<script lang="ts">
export default {
  name: "settings.about",
  inheritAttrs: false,
};
</script>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";
import UpdateStatus from "@/web/runeglass/UpdateStatus.vue";

const { t } = useI18n();
const version = Host.version;
</script>
