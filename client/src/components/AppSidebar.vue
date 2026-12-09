<template>
  <!-- Sidebar -->
  <div
    class="shrink-0 transition-all duration-300 ease-in-out"
    :class="sidebarContainerClass"
  >
    <aside
      id="app-sidebar"
      class="flex flex-col !gap-5 border-surface-200 bg-white transition-all duration-300 overflow-hidden"
      :class="sidebarClass"
    >
      <!-- Header -->
      <div
        class="flex items-center !px-1"
        :class="collapsed ? 'justify-center' : 'justify-between'"
      >
        <div class="flex items-center !gap-2">
          <div
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-500"
          >
            <AppIcon
              name="brand"
              class="text-white"
              style="font-size: 0.7rem"
            />
          </div>
          <span
            v-if="!collapsed"
            class="text-sm font-bold tracking-tight text-surface-900"
          >
            Rooms
          </span>
        </div>
        <Button
          v-if="!collapsed"
          ref="closeButton"
          :aria-label="isMobile ? 'Close menu' : 'Collapse sidebar'"
          severity="secondary"
          text
          size="small"
          @click="expanded = false"
        >
          <template #icon>
            <AppIcon :name="isMobile ? 'close' : 'collapse'" />
          </template>
        </Button>
      </div>

      <!-- Navigation -->
      <nav class="flex flex-col !gap-1">
        <router-link
          v-for="item in items"
          :key="item.route.name"
          :to="item.route"
          class="flex items-center rounded-lg text-sm font-medium text-surface-500 transition-colors hover:bg-surface-50 hover:text-surface-900"
          :class="collapsed ? 'justify-center !p-2.5' : '!gap-3 !px-3 !py-2.5'"
          exact-active-class="!bg-primary-50 !text-primary-600"
          @click="isMobile && (expanded = false)"
        >
          <AppIcon :name="item.icon" style="font-size: 0.8rem" />
          <span v-if="!collapsed">{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="flex-1" />

      <!-- Primary actions -->
      <RoleGate v-if="isHomeRoute" :capability="$cap.rooms.create">
        <div
          class="flex flex-col rounded-xl bg-surface-50 w-full"
          :class="collapsed ? '!gap-1 !p-1.5 items-center' : '!gap-2 !p-2'"
        >
          <Button
            v-if="showCreateButton"
            :label="collapsed ? undefined : 'Create room'"
            :size="collapsed ? 'small' : undefined"
            :class="collapsed ? '' : 'w-full'"
            @click="createRoomVisible = true"
          >
            <template #icon>
              <AppIcon name="plus" />
            </template>
          </Button>
          <SelectButton
            v-if="!collapsed"
            :model-value="roomView"
            :options="viewOptions"
            :allow-empty="false"
            option-label="label"
            option-value="value"
            fluid
            @update:model-value="pickView"
          />
          <Button
            v-else
            v-tooltip.right="
              roomView === RoomView.Host ? 'Switch to Play' : 'Switch to Host'
            "
            size="small"
            variant="outlined"
            class="w-full"
            @click="
              roomView =
                roomView === RoomView.Host ? RoomView.Play : RoomView.Host
            "
          >
            <template #icon>
              <AppIcon
                :name="roomView === RoomView.Host ? 'switchToPlay' : 'play'"
              />
            </template>
          </Button>
        </div>
      </RoleGate>

      <!-- User -->
      <div
        class="flex flex-col border-t border-surface-100 !pt-4 w-full"
        :class="collapsed ? '!gap-1 items-center' : '!gap-2'"
      >
        <!-- PROF-26: your own avatar is the way to your profile. -->
        <router-link
          v-if="!collapsed"
          :to="ownProfile"
          aria-label="Your profile"
          class="flex items-center !gap-2 rounded-full border border-surface-200 bg-surface-50 !px-3 !py-1.5 transition-colors hover:border-primary-200 hover:bg-primary-50"
          exact-active-class="!border-primary-200 !bg-primary-50"
          @click="isMobile && (expanded = false)"
        >
          <PlayerAvatar
            :name="avatarName"
            :picture-url="authStore.account?.picture_url"
            class="h-5 w-5 text-[0.55rem]"
          />
          <span class="truncate text-xs font-medium text-surface-600">
            {{ authStore?.user?.email }}
          </span>
        </router-link>
        <router-link
          v-else
          :to="ownProfile"
          aria-label="Your profile"
          title="Your profile"
          class="flex justify-center rounded-full"
        >
          <PlayerAvatar
            :name="avatarName"
            :picture-url="authStore.account?.picture_url"
            class="h-7 w-7 text-[0.6rem]"
          />
        </router-link>
        <Button
          :label="collapsed ? undefined : 'Sign out'"
          severity="secondary"
          text
          size="small"
          :class="collapsed ? '' : 'w-full'"
          @click="handleLogout"
        >
          <template #icon>
            <AppIcon name="signOut" />
          </template>
        </Button>
      </div>

      <!-- Collapse toggle (desktop only) -->
      <button
        v-if="!isMobile && !expanded"
        class="flex w-full items-center justify-center rounded-lg !py-1.5 text-surface-400 hover:bg-surface-50 hover:text-surface-600 cursor-pointer border-none outline-none bg-transparent transition-colors"
        @click="expanded = true"
      >
        <AppIcon name="expand" style="font-size: 0.65rem" />
      </button>
    </aside>
  </div>

  <!-- Mobile drawer handle (NAV-10). A right-edge swipe is the real way in;
       this is the hairline that makes it discoverable, so it's a grab pill
       rather than a button — no card, border, shadow or icon to sit on top of
       the view. The touch target around it is invisible and much larger than
       the line. -->
  <button
    v-if="isMobile && !expanded"
    type="button"
    aria-label="Open menu"
    aria-controls="app-sidebar"
    :aria-expanded="expanded"
    class="group fixed right-0 top-1/2 z-40 flex h-16 w-6 -translate-y-1/2 cursor-pointer items-center justify-end border-none bg-transparent outline-none"
    @click="openMenu"
  >
    <span
      class="h-11 w-1 rounded-l-full bg-surface-400/60 transition-colors group-hover:bg-surface-400 group-focus-visible:bg-primary-400"
    />
  </button>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";
import { RouterLink, useRouter } from "vue-router";
import { computed, nextTick, useTemplateRef } from "vue";
import { Button, SelectButton } from "primevue";
import { useAuthStore } from "@/stores/auth";
import { useRoleStore } from "@/stores/role";
import { useRoomView } from "@/composables/useRoomView";
import { useCreateRoom } from "@/composables/useCreateRoom";
import { useMenuExpanded } from "@/composables/useMenuExpanded";
import { useSwipe } from "@/composables/useSwipe";
import {
  backSwipeCanStart,
  drawerSwipeCanStart,
  hasInAppHistory,
  isStandalone,
} from "@/composables/edgeGestures";
import { useIsPhone } from "@/composables/useIsPhone";
import { RoomView } from "@/constants";
import { signOut, getAuth } from "firebase/auth";
import RoleGate from "./RoleGate.vue";
import PlayerAvatar from "./PlayerAvatar.vue";

const expanded = useMenuExpanded();

const authStore = useAuthStore();
const roleStore = useRoleStore();
const auth = getAuth();
const router = useRouter();

const roomView = useRoomView();
const createRoomVisible = useCreateRoom();
const showCreateButton = computed(() => roomView.value === RoomView.Host);

const isMobile = useIsPhone();

const collapsed = computed(() => !isMobile.value && !expanded.value);

// Opening the drawer unmounts the handle that was just pressed, which would
// drop focus back to <body>. Hand it to the drawer's close button instead.
const closeButton = useTemplateRef<{ $el: HTMLButtonElement }>("closeButton");

const openMenu = async () => {
  expanded.value = true;
  await nextTick();
  closeButton.value?.$el.focus();
};

// Swipe is the primary way in and out of the drawer on mobile (NAV-10): a
// leftward drag from the right edge opens it, a rightward drag across it
// closes it. The left edge is "back" (NAV-11), and only in an installed app:
// a browser already does that itself. Both are wired here because they share
// the screen, and back mustn't fire under the open drawer.
useSwipe({
  enabled: isMobile,
  canStart: ({ x }) =>
    drawerSwipeCanStart(x, window.innerWidth, expanded.value),
  onSwipeLeft: () => !expanded.value && openMenu(),
  onSwipeRight: () => (expanded.value = false),
});

useSwipe({
  enabled: () => !(isMobile.value && expanded.value),
  canStart: ({ x }) =>
    backSwipeCanStart(x) && isStandalone() && hasInAppHistory(),
  onSwipeRight: () => router.back(),
});

const sidebarContainerClass = computed(() => {
  if (isMobile.value) {
    return [
      "fixed inset-y-0 right-0 z-50 w-full",
      expanded.value ? "translate-x-0" : "translate-x-full invisible",
    ];
  }
  return expanded.value ? "w-72 !ml-4 !mr-2" : "w-16 !ml-4 !mr-2";
});

const sidebarClass = computed(() => {
  if (isMobile.value) {
    return "h-full w-full !p-3";
  }
  // Expanding swaps in the labelled layout at once while the card is still
  // 64px wide, so without a floor every row rewraps on every frame of the
  // width transition ("Create room" breaks onto two lines and shoves the rest
  // down). Holding each row at its final width (w-72 less p-3 and the border)
  // lets the card's overflow-hidden reveal it instead.
  return [
    "sticky top-4 rounded-xl h-[calc(100dvh-2rem)] border",
    expanded.value
      ? "w-72 !p-3 opacity-100 *:min-w-[calc(18rem-1.5rem-2px)]"
      : "w-16 !p-2 opacity-100 items-center",
  ];
});

const viewOptions = [
  { label: "Host", value: RoomView.Host },
  { label: "Play", value: RoomView.Play },
];

// NAV-14: on a phone the drawer covers the view that was just picked.
const pickView = (view: RoomView) => {
  roomView.value = view;
  if (isMobile.value) expanded.value = false;
};

// Each entry says who it's for; the sidebar shows only the visible ones.
// Settings is for someone who manages a venue (SET-10), since for anyone else
// the page would have nothing to show.
const items = computed(() =>
  [
    {
      label: "Home",
      icon: "home" as const,
      route: { name: "home" },
      visible: true,
    },
    {
      label: "Settings",
      icon: "settings" as const,
      route: { name: "settings" },
      visible: roleStore.managesVenue,
    },
  ].filter((item) => item.visible)
);

const avatarName = computed(() => authStore.account?.name ?? "");

// PROF-26. The sidebar only shows once the account has loaded (main.ts waits
// for it), so the id is always there.
const ownProfile = computed(() => ({
  name: "player-profile",
  params: { id: authStore.account?.id },
}));

const isHomeRoute = computed(() => router.currentRoute.value.name === "home");

const handleLogout = async () => {
  await signOut(auth);
  router.push({ name: "auth" });
};
</script>
