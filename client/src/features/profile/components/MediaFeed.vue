<template>
  <!-- The snapping stream of photos and clips, shared by the profile viewer
       (PROF-73) and the Feed page (FEED-10). It fills its parent; the parent
       adds its own overlays through the slot, which gets the item on screen. -->
  <div class="relative h-full w-full">
    <!-- One item per screen, snapping like a feed. Native scroll-snap follows
         the finger and also answers the wheel and the arrow keys once
         focused. -->
    <div
      ref="scroller"
      tabindex="0"
      aria-label="Swipe up or down for the next or previous post"
      class="h-full w-full snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none [scrollbar-width:none]"
      data-media-feed
      @scroll.passive="onScroll"
    >
      <MediaSlide
        v-for="(item, i) in items"
        :key="item.id"
        :item="item"
        :near="Math.abs(i - index) <= 1"
        :active="i === index && i === settledIndex"
        :muted="muted"
        :label="`${i + 1} of ${items.length}`"
        @toggle-mute="toggleMute"
        @sound-blocked="muted = true"
      />
    </div>

    <p class="sr-only" aria-live="polite">{{ position }}</p>

    <!-- PROF-73: the sound state of the clip on screen. A tap flashes the new
         state in the middle; muted also stays in the corner, so a clip the
         browser started silently says why it's quiet. -->
    <template v-if="current?.kind === 'video'">
      <Transition
        leave-active-class="transition duration-300"
        leave-to-class="opacity-0 scale-90"
      >
        <span
          v-if="flash"
          :key="flash"
          class="pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white"
          aria-hidden="true"
          data-mute-flash
        >
          <AppIcon :name="muted ? 'muted' : 'sound'" class="text-2xl" />
        </span>
      </Transition>
      <span
        v-if="muted"
        class="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white"
        data-muted
      >
        <AppIcon name="muted" class="text-sm" aria-hidden="true" />
        <span class="sr-only">Muted</span>
      </span>
    </template>

    <slot :item="current" />
  </div>
</template>

<script setup lang="ts" generic="T extends MediaItem">
import AppIcon from "@/components/AppIcon.vue";
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import type { MediaItem } from "@football/shared";
import MediaSlide from "./MediaSlide.vue";

const props = defineProps<{
  items: T[];
}>();

const emit = defineEmits<{
  // The item the feed came to rest on.
  settle: [id: number];
}>();

// Both are read when the feed mounts (it opens on `index` before anything
// paints) and written as the player swipes and taps. A parent that doesn't
// bind them gets the defaults: the first item, with sound.
const index = defineModel<number>("index", { default: 0 });
const muted = defineModel<boolean>("muted", { default: false });

const scroller = useTemplateRef<HTMLElement>("scroller");
const current = computed(() => props.items[index.value]);
const position = computed(() =>
  props.items.length ? `${index.value + 1} of ${props.items.length}` : ""
);

// Where the feed last came to rest. A clip plays only there, so it doesn't
// start mid-swipe, and stops as soon as the swipe carries it away.
const settledIndex = ref(index.value);

// Reported once the scroll has rested, not on every frame: the profile viewer
// puts it in the URL, and browsers throttle history updates.
let settleTimer: ReturnType<typeof setTimeout> | undefined;
const settleSoon = () => {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (!current.value) return;
    settledIndex.value = index.value;
    emit("settle", current.value.id);
  }, 150);
};

const flash = ref(0);
let flashTimer: ReturnType<typeof setTimeout> | undefined;
const toggleMute = () => {
  muted.value = !muted.value;
  clearTimeout(flashTimer);
  flash.value++;
  flashTimer = setTimeout(() => (flash.value = 0), 700);
};

// Jump straight to the opening item before anything paints, so no other photo
// flashes past.
watch(
  scroller,
  (el) => {
    if (!el) return;
    el.scrollTop = index.value * el.clientHeight;
    el.focus({ preventScroll: true });
  },
  { flush: "post" }
);

const onScroll = () => {
  const el = scroller.value;
  if (!el?.clientHeight) return;
  const nearest = Math.round(el.scrollTop / el.clientHeight);
  index.value = Math.min(Math.max(nearest, 0), props.items.length - 1);
  settleSoon();
};

// After a delete the list comes back shorter. The feed keeps its scroll
// offset, so the next item has moved up into view; the last one gone means
// the one before it. (A viewer with nothing left closes itself.)
watch(
  () => props.items,
  (items) => {
    if (!scroller.value || !items.length) return;
    index.value = Math.min(index.value, items.length - 1);
    settleSoon();
  }
);

onBeforeUnmount(() => {
  clearTimeout(settleTimer);
  clearTimeout(flashTimer);
});
</script>
