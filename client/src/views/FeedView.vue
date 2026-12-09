<template>
  <!-- FEED-10: fills the content area edge to edge; the floating nav sits over
       it (App.vue gives this page no padding). Dark, so a photo or clip is
       the only light on the screen. -->
  <div class="relative h-full w-full bg-black text-white">
    <MediaFeed
      v-if="items.length"
      v-model:index="index"
      v-model:muted="muted"
      :items="items"
    >
      <!-- FEED-13: who posted it, above the nav's reach: the nav is about
           5rem tall, with its raised centre button. One link, so the picture
           and the name both open the profile. -->
      <template #default="{ item }">
        <RouterLink
          v-if="item"
          :to="{ name: 'player-profile', params: { id: item.poster.id } }"
          class="absolute left-4 bottom-[calc(env(safe-area-inset-bottom)+6rem)] flex min-h-11 max-w-[calc(100%-5rem)] items-center !gap-2 rounded-full bg-black/45 !py-1 !pl-1 !pr-4 text-white no-underline outline-none backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-emerald-400"
          data-poster
        >
          <PlayerAvatar
            :name="item.poster.name"
            :picture-url="item.poster.picture_url"
            class="size-9 text-xs"
          />
          <span class="truncate text-sm font-medium">
            {{ item.poster.name }}
          </span>
        </RouterLink>
      </template>
    </MediaFeed>

    <div
      v-else-if="isPending"
      class="flex h-full items-center justify-center text-white/60"
      role="status"
    >
      <AppIcon name="spinner" spin class="text-2xl" />
      <span class="sr-only">Loading the feed</span>
    </div>

    <div
      v-else-if="isError"
      class="flex h-full flex-col items-center justify-center !gap-3 !px-6 text-center"
      role="alert"
    >
      <p class="text-sm text-white/70">The feed couldn't be loaded.</p>
      <button type="button" :class="pill" @click="() => refetch()">
        Try again
      </button>
    </div>

    <!-- FEED-14 -->
    <div
      v-else
      class="flex h-full flex-col items-center justify-center !gap-4 !px-6 text-center"
      data-empty
    >
      <AppIcon name="image" class="text-3xl text-white/40" />
      <p class="text-sm text-white/70">Nobody has posted yet. Be the first.</p>
      <RouterLink :to="ownProfile" :class="pill" class="no-underline">
        Add your first photo or clip
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import PlayerAvatar from "@/components/PlayerAvatar.vue";
import { computed, ref, watch } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import { RouterLink, onBeforeRouteLeave, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import MediaFeed from "@/features/profile/components/MediaFeed.vue";
import { useGetFeed } from "@/features/feed/composables/queries";
import {
  feedRestarts,
  saveFeedPlace,
  restoreFeedPlace,
} from "@/features/feed/composables/feedVisit";

// How many items before the end the next page is asked for (FEED-12).
const PREFETCH_AHEAD = 4;

const router = useRouter();
const queryClient = useQueryClient();
const authStore = useAuthStore();

// Back from a poster's profile (FEED-13) keeps the stream and the place in
// it; any other arrival starts again from the newest (FEED-44), muted (FEED-20).
const savedPlace = restoreFeedPlace(router.options.history.state.forward);
if (!savedPlace) queryClient.removeQueries({ queryKey: ["feed"] });

console.log(router.options.history.state.forward, "????");

const {
  items,
  isPending,
  isError,
  hasNextPage,
  isFetchingNextPage,
  refetch,
  fetchNextPage,
} = useGetFeed();
const index = ref(savedPlace?.index ?? 0);
const muted = ref(savedPlace?.muted ?? true);

// On every swipe and every new page: near the end, load the next page.
watch([index, () => items.value.length], () => {
  const itemsAhead = items.value.length - index.value;
  if (
    itemsAhead <= PREFETCH_AHEAD &&
    hasNextPage.value &&
    !isFetchingNextPage.value
  ) {
    fetchNextPage();
  }
});

// FEED-16: the nav's Feed button, tapped on the Feed. Resetting empties the
// stream, so the feed unmounts and mounts again from the top once the new
// first page lands.
watch(feedRestarts, () => {
  index.value = 0;
  muted.value = true;
  queryClient.resetQueries({ queryKey: ["feed"] });
});

onBeforeRouteLeave((to) => {
  if (to.name === "player-profile") {
    saveFeedPlace({
      index: index.value,
      muted: muted.value,
      profilePath: to.fullPath,
    });
  }
});

const ownProfile = computed(() => ({
  name: "player-profile",
  params: { id: authStore.account?.id },
}));

const pill =
  "flex min-h-11 items-center rounded-full border border-white/30 bg-white/10 !px-5 text-sm font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400";
</script>
