<template>
  <!-- A bubble floating over the page, centred on the content area it sits in
       and clear of the home indicator (NAV-20). The strip around it ignores
       pointers, so the page under it stays scrollable. -->
  <nav
    aria-label="Main"
    class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center !pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
  >
    <!-- Glass: a strong blur that keeps the page's colour, a thin highlight
         along the top edge where light would catch it, and a soft deep
         shadow underneath. -->
    <div
      class="pointer-events-auto flex items-center !gap-1 rounded-full border border-white/60 bg-white/60 !p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_10px_30px_-8px_rgba(15,23,42,.3)] backdrop-blur-2xl backdrop-saturate-150"
    >
      <!-- NAV-22. A manager sees a real switch: Host and Play side by side, a
           white knob under the current view. One tap does what the button
           always did (play, below), so off Home it still just goes back
           without switching; the knob only moves when the view does. -->
      <button
        v-if="managesVenue"
        type="button"
        :aria-label="playLabel"
        :aria-current="onHome ? 'page' : undefined"
        class="relative flex h-11 w-[5.5rem] cursor-pointer touch-manipulation items-center rounded-full border-none bg-surface-900/[0.06] !p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,.08)] outline-none transition-transform duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-emerald-400"
        @click="tap(play)"
      >
        <span
          aria-hidden="true"
          class="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,.12)] transition-transform duration-300 ease-[cubic-bezier(.34,1.4,.64,1)] motion-reduce:transition-none"
          :class="roomView === RoomView.Play && 'translate-x-full'"
        />
        <span
          v-for="option in switchOptions"
          :key="option.view"
          aria-hidden="true"
          class="relative z-10 flex flex-1 items-center justify-center transition-colors duration-300"
          :class="switchIconClass(option.view)"
        >
          <AppIcon
            :name="option.icon"
            :strong="onHome && roomView === option.view"
            class="text-base"
          />
        </span>
      </button>

      <button
        v-else
        type="button"
        :aria-label="playLabel"
        :aria-current="onHome ? 'page' : undefined"
        :class="[side, onHome && current]"
        @click="tap(play)"
      >
        <AppIcon :name="playIcon" :strong="onHome" class="text-lg" />
      </button>

      <!-- NAV-21: the main action, the only colour in the bubble. It rises
           out of the top, ringed in white like a cut-out; the negative
           margins keep it taking a normal button's room, so the bubble
           doesn't grow around it. -->
      <RouterLink
        :to="{ name: 'feed' }"
        aria-label="Feed"
        class="!mx-1 !-my-2 flex size-14 -translate-y-3 touch-manipulation items-center justify-center rounded-full bg-gradient-to-b from-primary-400 to-primary-600 text-white shadow-lg shadow-primary-500/40 outline-none ring-4 ring-white/80 transition-transform duration-150 active:scale-95 focus-visible:ring-emerald-400"
        @click="tap(onFeed ? restartFeed : undefined)"
      >
        <!-- Away from Feed the icon's strokes are painted with a neon gradient
             that turns forever, inviting a tap; on Feed it's plain white.
             It turns once every 3s, and holds still with reduced motion. -->
        <svg v-if="!onFeed" aria-hidden="true" class="absolute size-0">
          <linearGradient
            id="feed-neon"
            gradientUnits="userSpaceOnUse"
            x1="2"
            y1="12"
            x2="22"
            y2="12"
            :gradientTransform="`rotate(${neonAngle} 12 12)`"
          >
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.35" stop-color="#67e8f9" />
            <stop offset="0.65" stop-color="#f0abfc" />
            <stop offset="1" stop-color="#ffffff" />
          </linearGradient>
        </svg>
        <AppIcon
          name="galleryVertical"
          :strong="onFeed"
          class="text-2xl"
          :class="!onFeed && 'feed-neon'"
        />
      </RouterLink>

      <!-- NAV-26: your own profile, linked the same way as the sidebar's
           avatar (PROF-26). RouterLink marks it current there. -->
      <RouterLink
        :to="ownProfile"
        aria-label="Your profile"
        :class="side"
        :exact-active-class="current"
        @click="tap()"
      >
        <AppIcon name="user" :strong="onOwnProfile" class="text-lg" />
      </RouterLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import { computed, ref, watchEffect } from "vue";
import { useMediaQuery, useRafFn } from "@vueuse/core";
import { RouterLink, useRoute, useRouter } from "vue-router";
import type { IconName } from "@/icons";
import { Cap, useRoleStore } from "@/stores/role";
import { useAuthStore } from "@/stores/auth";
import { RoomView } from "@/constants";
import { restartFeed } from "@/features/feed/composables/feedVisit";
import { useRoomView } from "@/composables/useRoomView";
import { useGameMode } from "@/features/rooms/composables/useGameMode";

const route = useRoute();
const router = useRouter();
const roleStore = useRoleStore();
const authStore = useAuthStore();
const roomView = useRoomView();
const { hasGame, returnToGame } = useGameMode();

const onHome = computed(() => route.name === "home");
const onFeed = computed(() => route.name === "feed");
const managesVenue = computed(() => roleStore.can(Cap.rooms.create));
const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

// The Feed icon's neon turn, driven per frame: Chrome won't animate a
// gradient that a CSS url() points at. Runs only while it's on show.
const neonAngle = ref(0);
const neon = useRafFn(({ delta }) => {
  neonAngle.value = (neonAngle.value + delta * 0.12) % 360;
});
watchEffect(() =>
  !onFeed.value && !reduceMotion.value ? neon.resume() : neon.pause()
);

// Side buttons stay quiet grey, so the Feed circle is the only colour in the
// bubble; the current place alone picks up the primary colour. Each one sinks
// a little under the finger.
const side =
  "flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-full border-none bg-transparent text-surface-500 outline-none transition-[color,background-color,transform] duration-150 hover:text-surface-800 active:scale-90 focus-visible:ring-2 focus-visible:ring-emerald-400";
const current = "!bg-primary-50/80 !text-primary-600";

// A tiny buzz on tap where the phone supports it (Android; iOS ignores it).
const tap = (action?: () => void) => {
  navigator.vibrate?.(8);
  action?.();
};

// The nav only shows once the account has loaded (main.ts waits for it).
const ownProfile = computed(() => ({
  name: "player-profile",
  params: { id: authStore.account?.id },
}));
const onOwnProfile = computed(
  () =>
    route.name === "player-profile" &&
    Number(route.params.id) === authStore.account?.id
);

// A manager gets the sidebar's Host / Play switch, with its icons and words;
// a player just gets Play.
const playLabel = computed(() => {
  if (!managesVenue.value) return "Play";
  return roomView.value === RoomView.Host ? "Switch to Play" : "Switch to Host";
});
const playIcon = computed<IconName>(() =>
  managesVenue.value && roomView.value === RoomView.Host ? "monitor" : "play"
);

// The switch's two sides, Host on the left as in the sidebar.
const switchOptions: { view: RoomView; icon: IconName }[] = [
  { view: RoomView.Host, icon: "monitor" },
  { view: RoomView.Play, icon: "feature.ball" },
];

// Only on Home does the knob's side take the primary colour. Elsewhere a tap
// just goes back, so the switch stays grey rather than look about to flip;
// the knob's side is a shade darker to show which view they'll land in.
const switchIconClass = (view: RoomView) => {
  if (roomView.value !== view) return "text-surface-400";
  return onHome.value ? "text-primary-600" : "text-surface-600";
};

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

<style scoped>
/* Paints the Feed icon's strokes with the turning gradient (#feed-neon, in
   the template), with a faint glow so it reads as neon on the purple. */
.feed-neon {
  filter: drop-shadow(0 0 2px rgb(255 255 255 / 0.45));
}

/* Iconify puts the stroke on an inner <g>, so it's set there, not on the
   <svg>. */
.feed-neon :deep([stroke]) {
  stroke: url(#feed-neon);
}
</style>
