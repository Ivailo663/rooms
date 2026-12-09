<template>
  <!-- PROF-73. A modal Dialog brings the focus trap, Escape, the stacking
       above the drawer and the page's scroll lock. -->
  <Dialog
    :visible="open"
    modal
    :draggable="false"
    class="!m-0 !h-dvh !max-h-none !w-screen !max-w-none !rounded-none !border-0 !bg-black !shadow-none"
    :pt="{ root: { 'aria-label': 'Posts' } }"
    @update:visible="(visible) => !visible && close()"
    @after-hide="emit('hidden', current?.id)"
  >
    <template #container>
      <!-- The drawer's swipes listen on the window (NAV-10); a touch in here
           stops before it, so a sideways drag can't open the drawer over the
           viewer. The left edge still passes, as it's "back" (NAV-11), which
           here closes the viewer. -->
      <div class="relative h-full w-full" @touchstart.passive="guardEdges">
        <MediaFeed
          v-model:index="index"
          :items="items"
          @settle="(id) => open && emit('settle', id)"
        >
          <button
            type="button"
            class="absolute left-2 top-[max(0.5rem,env(safe-area-inset-top))] flex h-12 w-12 items-center justify-center text-white"
            aria-label="Close"
            data-close-viewer
            @click="close"
          >
            <span
              class="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
            >
              <AppIcon name="close" class="text-lg" aria-hidden="true" />
            </span>
          </button>

          <MediaDelete
            v-if="own && current"
            :item="current"
            :player-id="playerId"
            size="viewer"
          />
        </MediaFeed>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import { computed, ref, watch } from "vue";
import { Dialog } from "primevue";
import type { MediaItem } from "@football/shared";
import MediaFeed from "./MediaFeed.vue";
import MediaDelete from "./MediaDelete.vue";
import { backSwipeCanStart } from "@/composables/edgeGestures";

const props = defineProps<{
  open: boolean;
  items: MediaItem[];
  // Read when the viewer opens; after that, the feed's scroll decides.
  startId: number | null;
  own: boolean;
  playerId: number;
}>();

const emit = defineEmits<{
  close: [];
  // The item the feed came to rest on.
  settle: [id: number];
  // Gone from the screen, with the item it was last showing.
  hidden: [lastId: number | undefined];
}>();

const index = ref(0);
const current = computed(() => props.items[index.value]);

// Closing drops a pending report, so it can't put ?media back afterwards: the
// feed's timer may outlive this call through the Dialog's leave transition,
// so `settle` above also checks `open`.
const close = () => emit("close");

// Set before the feed renders, so only the tapped item and its neighbours
// start loading.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    const start = props.items.findIndex((item) => item.id === props.startId);
    // A link to an item that's gone: nothing to show.
    if (start === -1) return close();
    index.value = start;
  },
  { immediate: true }
);

// The last item deleted: nothing left to view. Watched as a count, so a list
// that is merely still loading doesn't count as emptied.
watch(
  () => props.items.length,
  (count, before) => {
    if (count === 0 && before > 0 && props.startId !== null) close();
  }
);

const guardEdges = (event: TouchEvent) => {
  const touch = event.touches[0];
  if (touch && !backSwipeCanStart(touch.clientX)) event.stopPropagation();
};
</script>
