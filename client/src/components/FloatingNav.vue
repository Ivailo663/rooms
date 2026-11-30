<template>
  <!-- A bubble floating over the page, centred on the content area it sits in
       and clear of the home indicator (NAV-20). The strip around it ignores
       pointers, so the page under it stays scrollable. -->
  <nav
    aria-label="Main"
    class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center !pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
  >
    <div
      class="pointer-events-auto flex items-center !gap-1 rounded-full border border-surface-200/40 bg-white/70 !p-1.5 shadow-lg backdrop-blur-xl"
    >
      <RouterLink
        :to="{ name: 'feed' }"
        aria-label="Feed"
        class="flex size-14 items-center justify-center rounded-full text-surface-500 outline-none transition-colors hover:bg-surface-100 focus-visible:ring-2 focus-visible:ring-emerald-400"
        active-class="!bg-primary-50 !text-primary-600"
      >
        <AppIcon name="feed" :strong="onFeed" class="text-2xl" />
      </RouterLink>

      <button
        type="button"
        :aria-label="playLabel"
        :aria-current="onHome ? 'page' : undefined"
        class="flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-full border-none bg-transparent text-surface-500 outline-none transition-colors hover:bg-surface-100 focus-visible:ring-2 focus-visible:ring-emerald-400"
        :class="{ '!bg-primary-50 !text-primary-600': onHome }"
        @click="play"
      >
        <AppIcon :name="playIcon" :strong="onHome" class="text-lg" />
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import type { IconName } from "@/icons";
import { Cap, useRoleStore } from "@/stores/role";
import { RoomView } from "@/constants";
import { useRoomView } from "@/composables/useRoomView";
import { useGameMode } from "@/features/rooms/composables/useGameMode";

const route = useRoute();
const router = useRouter();
const roleStore = useRoleStore();
const roomView = useRoomView();
const { hasGame, returnToGame } = useGameMode();

const onHome = computed(() => route.name === "home");
const onFeed = computed(() => route.name === "feed");
const managesVenue = computed(() => roleStore.can(Cap.rooms.create));

// A manager gets the sidebar's Host / Play switch, with its icons and words;
// a player just gets Play.
const playLabel = computed(() => {
  if (!managesVenue.value) return "Play";
  return roomView.value === RoomView.Host ? "Switch to Play" : "Switch to Host";
});
const playIcon = computed<IconName>(() =>
  managesVenue.value && roomView.value === RoomView.Host
    ? "switchToPlay"
    : "play"
);

const play = () => {
  if (managesVenue.value && onHome.value) {
    roomView.value =
      roomView.value === RoomView.Host ? RoomView.Play : RoomView.Host;
    return;
  }

  // Back home in the view they were last in. A player with a game goes to its
  // hub; returnToGame also freezes the deck until the hub mounts, so it is
  // only for someone who has one.
  if (!managesVenue.value && hasGame.value) returnToGame();
  if (!onHome.value) router.push({ name: "home" });
};
</script>
