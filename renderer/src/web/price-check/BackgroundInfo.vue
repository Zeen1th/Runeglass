<template>
  <div v-if="updateInfo" class="mx-4 mt-2 rounded bg-gray-900 px-2 py-1">
    <p>{{ updateInfo.str1 }}</p>
    <p class="text-gray-500">{{ updateInfo.str2 }}</p>
  </div>
  <div v-if="leagues.isLoading.value" class="px-4 pt-2">
    <i class="fas fa-info-circle text-gray-600"></i>
    {{ t("app.leagues_loading") }}
  </div>
  <ui-error-box class="mx-4 mt-4" v-else-if="leagues.error.value">
    <template #name>{{ t("app.leagues_failed") }}</template>
    <p>{{ t("app.leagues_failed_help") }}</p>
    <template #actions>
      <button class="btn" @click="leagues.load">{{ t("Retry") }}</button>
      <button class="btn" @click="openCaptcha">{{ t("Browser") }}</button>
    </template>
  </ui-error-box>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import { useLeagues } from "@/web/background/Leagues";
import { Host } from "@/web/background/IPC";
import { poeWebApi } from "@/web/Config";

import UiErrorBox from "@/web/ui/UiErrorBox.vue";

const showBrowser = inject<(url: string) => void>("builtin-browser")!;

const { t } = useI18n();

const updateInfo = computed(() => {
  const info = Host.updateInfo.value;
  if (info.state !== "update-available" && info.state !== "update-downloaded") {
    return null;
  }
  return {
    str1: t("updates.available", [info.version]),
    str2: t("updates.see_settings"),
  };
});

const leagues = useLeagues();

function openCaptcha() {
  showBrowser(`https://${poeWebApi()}/api/trade2/data/leagues`);
}
</script>
