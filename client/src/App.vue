<template>
  <div
    v-if="!authStore.initialized"
    class="flex min-h-[100dvh] items-center justify-center bg-surface-50"
  >
    <div class="flex items-center !gap-3 text-surface-400">
      <AppIcon name="spinner" spin class="text-xl" />
      <span class="text-sm font-medium">Loading…</span>
    </div>
  </div>

  <!-- AUTH-24: nothing else renders until the sign-up box is ticked. -->
  <TermsGate v-else-if="authStore.needsTerms" />

  <div
    v-else
    class="flex h-[100dvh] bg-gradient-to-b from-slate-50 via-sky-50/40 to-emerald-50/30"
  >
    <!-- NAV-15: signing in sets the user before the app leaves /auth. -->
    <AppSidebar v-if="authStore.user && route.name !== 'auth'" />

    <!-- Main content. On a phone (below md, as useIsPhone) there's no bottom
         padding: the deck's next card peeks up and runs off the screen's edge,
         like a native app, instead of stopping short above a strip of padding.
         Only the safe area under an iPhone's home indicator is kept clear
         (0 everywhere else). Wider screens keep the usual 16px. The floating
         nav sits in the column, not in the scroller, so it stays put while
         the page scrolls under it (NAV-20, NAV-25). The Feed fills the column
         edge to edge and does its own scrolling (FEED-10). -->
    <div class="relative h-[100dvh] min-w-0 flex-1">
      <div
        class="h-full"
        :class="
          route.name === 'feed'
            ? 'overflow-hidden'
            : 'overflow-y-auto !px-4 !pt-4 !pb-[env(safe-area-inset-bottom)] md:!pb-4'
        "
      >
        <RouterView />
      </div>

      <FloatingNav v-if="authStore.user && route.name !== 'auth'" />
    </div>
  </div>

  <ConfirmDialog
    :closable="false"
    :pt="{
      root: {
        class: '!rounded-2xl !border !border-surface-100 !shadow-lg !max-w-sm',
      },
      header: { class: '!px-5 !pt-5 !pb-0 !border-none' },
      title: { class: '!text-base !font-semibold !text-surface-900' },
      content: { class: '!px-5 !py-3' },
      message: { class: '!text-sm !leading-relaxed !text-surface-500' },
      footer: {
        class: '!px-5 !pb-5 !pt-3 !border-none !gap-2 flex !justify-end',
      },
    }"
  />
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import { RouterView, useRoute } from "vue-router";
import { watch } from "vue";
import ConfirmDialog from "primevue/confirmdialog";
import { useAuthStore } from "./stores/auth";
import AppSidebar from "./components/AppSidebar.vue";
import TermsGate from "./components/TermsGate.vue";
import FloatingNav from "./components/FloatingNav.vue";
import { useJoinRequestSync } from "./features/rooms/composables/useJoinRequestSync";
import { useRoomView } from "./composables/useRoomView";
import { menuStartsOpen, useMenuExpanded } from "./composables/useMenuExpanded";
import { useIsPhone } from "./composables/useIsPhone";

const authStore = useAuthStore();
const route = useRoute();

// Play mode is a focused, "in the game" surface — on desktop the sidebar starts
// collapsed there and expanded in Host; on a phone the drawer starts closed.
// Manual toggles still stick until the view changes again.
const roomView = useRoomView();
const menuExpanded = useMenuExpanded();
const isPhone = useIsPhone();
menuExpanded.value = menuStartsOpen(roomView.value, isPhone.value);

watch(roomView, (view) => {
  menuExpanded.value = menuStartsOpen(view, isPhone.value);
});

// App-wide realtime sync for join-request events.
useJoinRequestSync();
</script>

<style scoped></style>
