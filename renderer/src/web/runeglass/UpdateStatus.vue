<template>
  <div :class="$style.box" role="status">
    <p :class="$style.message">{{ message }}</p>
    <div
      v-if="info.state === 'update-downloading'"
      :class="$style.track"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="info.percent"
    >
      <div :style="{ transform: `scaleX(${info.percent / 100})` }"></div>
    </div>
    <p v-if="note" :class="$style.note">{{ note }}</p>
    <a
      v-if="info.state === 'update-available' && info.noDownloadReason"
      :class="$style.main"
      href="https://github.com/Zeen1th/Runeglass/releases/latest"
      target="_blank"
      >{{ t("updates.downloads_page") }}</a
    >
    <button
      v-else-if="info.state === 'update-available'"
      :class="$style.main"
      @click="act('download-update')"
    >
      {{ t("updates.download", [info.version]) }}
    </button>
    <button
      v-else-if="info.state === 'update-downloaded'"
      :class="$style.main"
      @click="act('update-and-restart')"
    >
      {{ t("updates.restart") }}
    </button>
    <button
      v-else-if="info.state !== 'update-downloading'"
      class="btn"
      :disabled="info.state === 'checking-for-update'"
      @click="act('check-for-update')"
    >
      {{ t("updates.check_now") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";

const { t } = useI18n();
const info = Host.updateInfo;

const message = computed(() => {
  const now = info.value;
  switch (now.state) {
    case "initial":
      return t("updates.never_checked");
    case "checking-for-update":
      return t("updates.checking");
    case "update-available":
      return t("updates.available", [now.version]);
    case "update-downloading":
      return t("updates.downloading_part", [now.version, now.percent]);
    case "update-downloaded":
      return t("updates.ready", [now.version]);
    case "update-not-available":
      return t("updates.latest");
    default:
      return t("updates.error");
  }
});

const note = computed(() => {
  switch (info.value.state) {
    case "update-available":
      return info.value.noDownloadReason ? t("updates.portable") : "";
    case "update-downloading":
      return t("updates.keep_playing");
    case "update-downloaded":
      return t("updates.installed_on_exit");
    case "error":
      return t("updates.error_help");
    default:
      return "";
  }
});

function act(
  action: "check-for-update" | "download-update" | "update-and-restart",
) {
  Host.sendEvent({ name: "CLIENT->MAIN::user-action", payload: { action } });
}
</script>

<style lang="postcss" module>
.box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  max-width: 24rem;
  padding: 1rem;
  background: #17120c;
}

.message {
  font-size: 1rem;
}

.note {
  line-height: 1.375;
  color: #b3a58a;
}

.track {
  width: 100%;
  height: 0.375rem;
  overflow: hidden;
  background: #0f0c08;

  > div {
    height: 100%;
    background: #e6bd5c;
    transform-origin: left;
    transition: transform 200ms ease-out;
  }
}

.main {
  padding: 0.25rem 0.875rem;
  color: #17120c;
  background: #e6bd5c;

  &:hover {
    background: #f2d07a;
  }
}

@media (prefers-reduced-motion: reduce) {
  .track > div {
    transition: none;
  }
}
</style>
