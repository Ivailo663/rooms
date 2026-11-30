<template>
  <!-- The top padding is the status pill's overhang: it hangs half its height
       above the card, and at full card height that half would fall outside the
       view, which clips it (CARD-37). The hub reserves the room itself rather
       than relying on whatever padding the view around it happens to have. -->
  <div
    class="flex h-full w-full flex-col items-center justify-around !gap-3 !pt-4"
  >
    <!-- Multi-game switcher -->
    <div v-if="orderedGames.length > 1" class="flex items-center !gap-1.5">
      <button
        v-for="game in orderedGames"
        :key="game.timeslotId"
        type="button"
        class="cursor-pointer rounded-xl border !px-3 !py-1.5 text-xs font-semibold transition-all outline-none"
        :class="
          game.timeslotId === primaryGame?.timeslotId
            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 shadow-sm'
            : 'border-surface-200/60 bg-white/60 text-surface-500 hover:border-surface-300 hover:text-surface-700'
        "
        @click="selectedGameId = game.timeslotId"
      >
        {{ shortDay(game, now) }} {{ game.label }}
      </button>
    </div>

    <!-- Matchday card. The shell exists only to be unclipped: the pill
         straddles the card's top edge (CARD-03), and the card itself has to
         keep overflow-hidden to round off its glow, which would otherwise cut
         the pill in half — no z-index can lift anything out of a clip. The
         size constraints live here so the card can stretch to fill them and
         give its scroller a height to work with. -->
    <div
      v-if="primaryGame"
      class="relative flex max-h-full min-h-0 w-full max-w-2xl"
    >
      <CardStatusPill :status="isFailed ? 'off' : 'joined'" />

      <div
        class="hub-card relative isolate w-full overflow-hidden rounded-3xl border bg-white"
        :class="
          isLive ? 'hub-card--live border-emerald-200' : 'border-surface-200/70'
        "
      >
        <!-- Emerald glow from the top: the accent carries the moment, not
             darkness. Brighter while the game is live. -->
        <div
          class="hub-glow pointer-events-none absolute inset-x-0 top-0 h-56"
          :class="{ 'hub-glow--live': isLive }"
        />
        <!-- Holding the leave button fades the whole card to a veil (CARD-35). -->
        <!-- Keyed by the game, so the next game gets a fresh, hidden veil
             instead of this one fading out over it (CARD-35). -->
        <HoldWash
          :key="primaryGame.timeslotId"
          action="leave"
          :active="leaveHolding || leaving"
          :committed="leaving"
        />

        <div class="flex h-full flex-col overflow-y-auto !p-3 sm:!p-8">
          <!-- Top row -->

          <button
            type="button"
            class="absolute top-[10px] right-[15px] flex items-center !gap-1.5 rounded-lg border-none !px-2 !py-1.5 !-mr-2 text-sm text-surface-400 hover:bg-surface-50 active:bg-surface-100 cursor-pointer"
            @click="emit('browse')"
          >
            More
            <i class="fa-solid fa-arrow-right" style="font-size: 0.6rem" />
          </button>

          <!-- Center: anticipation / live -->
          <div
            class="flex flex-col items-center !gap-1 !pt-2 !pb-2 text-center"
          >
            <template v-if="isFailed">
              <span
                class="text-xs font-bold uppercase tracking-[0.3em] text-rose-500"
              >
                Not enough players
              </span>
              <span
                class="!mt-2 text-4xl font-bold text-surface-900 sm:text-5xl"
              >
                Game's off
              </span>
              <span class="!mt-1 text-sm text-surface-400">
                This slot didn't reach the minimum this week, so it won't run
              </span>
            </template>

            <template v-else-if="isLive">
              <span
                class="flex items-center !gap-3 text-xs font-bold uppercase tracking-[0.3em] text-emerald-600"
              >
                <span class="relative flex h-2 w-2">
                  <span
                    class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"
                  />
                  <span
                    class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"
                  />
                </span>
                Live
              </span>
              <span
                class="!mt-2 text-6xl font-bold tabular-nums text-emerald-600 sm:text-7xl"
              >
                {{ elapsed }}'
              </span>
              <span class="!mt-1 text-sm text-surface-400">
                Game on — kicked off at {{ primaryGame.label }}
              </span>
            </template>

            <template v-else>
              <span
                class="text-xs font-bold uppercase tracking-[0.3em] text-surface-400 !mb-2"
              >
                Kicks off in
              </span>
              <span
                class="text-4xl font-bold tabular-nums text-surface-900 sm:text-7xl"
              >
                {{ countdown }}
              </span>
              <span class="text-xs text-surface-400">
                ( {{ dayDisplay(primaryGame, now) }} at
                {{ primaryGame.label }} )
              </span>
            </template>

            <div class="!mt-6 flex flex-col items-center !gap-1">
              <h2 class="text-1xl font-bold leading-tight text-surface-900">
                {{ primaryGame.roomName }}
              </h2>
              <span class="flex items-center !gap-1.5 text-xs text-surface-400">
                <i
                  class="fa-solid fa-location-dot"
                  style="font-size: 0.55rem"
                />
                {{ primaryGame.address || "Location not set" }}
              </span>
            </div>

            <!-- Features + price: a compact, legible chip row -->
            <div
              v-if="features.length || primaryGame.price"
              class="!mt-3 flex flex-wrap items-center justify-center !gap-2"
            >
              <span
                v-for="feature in features"
                :key="feature"
                class="inline-flex items-center !gap-1.5 rounded-full bg-surface-100 !px-3 !py-1.5 text-xs font-medium text-surface-600"
              >
                <i
                  :class="['fa-solid', featureIconMap[feature] ?? 'fa-circle']"
                  style="font-size: 0.5rem"
                />
                {{ feature }}
              </span>
              <span
                v-if="primaryGame.price"
                class="inline-flex items-center !gap-1 rounded-full bg-emerald-50 !px-3 !py-1.5 text-xs font-bold text-emerald-700"
              >
                {{ primaryGame.price }}€
              </span>
            </div>
          </div>

          <SlotRoster
            class="!mt-4 sm:!mt-6"
            :players="primaryGame.players"
            :max-players="primaryGame.max_players"
            :current-user-id="currentUserId"
          />

          <!-- Pending requests elsewhere -->
          <div
            v-if="pendingSlots.length"
            class="!mt-3 flex flex-col !gap-1.5 rounded-2xl border border-amber-100 bg-amber-50/60 !px-4 !py-3"
          >
            <span
              v-for="slot in pendingSlots"
              :key="slot.timeslotId"
              class="flex items-center !gap-2 text-xs text-amber-700"
            >
              <i class="fa-solid fa-user-clock" style="font-size: 0.6rem" />
              {{ slot.roomName }} · {{ shortDay(slot, now) }} {{ slot.label }} —
              awaiting approval
            </span>
          </div>

          <!-- Leave, or why not, alone under the roster: the facts are already
               in large type above. -->
          <SlotFooter
            class="border-surface-100"
            :state="leavability.canLeave ? 'leave' : 'cantLeave'"
            :label="leavability.label"
            :icon="leavability.icon"
            :pending="leaving || leaveMutation.isPending.value"
            @leave="handleLeave"
            @holding="leaveHolding = $event"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import { socket } from "@/socket";
import type { JoinedSlotSummary } from "@football/shared";
import { useAuthStore } from "@/stores/auth";
import { useLeaveTimeslot } from "../composables/queries";
import { useGameMode, handingOver } from "../composables/useGameMode";
import { useNow } from "../composables/useNow";
import { isSlotLiveNow, isSlotFailedNow } from "../composables/isSlotLiveNow";
import {
  getSlotLeavability,
  type Leavability,
} from "../composables/slotJoinability";
import {
  dayDisplay,
  shortDay,
  minutesUntil,
  formatCountdown,
  elapsedMinutes,
} from "../composables/gameTime";
import CardStatusPill from "../components/CardStatusPill.vue";
import SlotRoster from "./SlotRoster.vue";
import SlotFooter from "./SlotFooter.vue";
import HoldWash from "./HoldWash.vue";

const TIMESLOT_MEMBERSHIP_CHANGED_EVENT = "timeslot-membership:changed";
const TIMESLOT_STATUS_CHANGED_EVENT = "timeslot-status:changed";

const emit = defineEmits<{ browse: [] }>();

const authStore = useAuthStore();
const queryClient = useQueryClient();
const leaveMutation = useLeaveTimeslot();
const { confirmedSlots, pendingSlots } = useGameMode();
const now = useNow();

const currentUserId = computed(() => authStore.user?.id);

const featureIconMap: Record<string, string> = {
  ball: "fa-futbol",
  showers: "fa-shower",
  parking: "fa-square-parking",
  lights: "fa-sun",
  water: "fa-bottle-water",
};

// Soonest game first (live counts as "now").
const orderedGames = computed(() =>
  [...confirmedSlots.value].sort(
    (a, b) => minutesUntil(a, now.value) - minutesUntil(b, now.value)
  )
);

const selectedGameId = ref<number | null>(null);
const primaryGame = computed<JoinedSlotSummary | undefined>(
  () =>
    orderedGames.value.find(
      (game) => game.timeslotId === selectedGameId.value
    ) ?? orderedGames.value[0]
);

const features = computed(() =>
  Array.isArray(primaryGame.value?.features)
    ? (primaryGame.value.features as string[])
    : []
);

const isLive = computed(
  () => !!primaryGame.value && isSlotLiveNow(primaryGame.value, now.value)
);

// The slot lost quorum at the cutoff and couldn't be redistributed — this
// occurrence won't run. Gated on the clock so a stale "failed" from a past
// occurrence doesn't bleed onto the next one that hasn't happened yet.
const isFailed = computed(
  () => !!primaryGame.value && isSlotFailedNow(primaryGame.value, now.value)
);

const elapsed = computed(() =>
  primaryGame.value
    ? elapsedMinutes(primaryGame.value.start_time, now.value)
    : 0
);

const countdown = computed(() =>
  primaryGame.value
    ? formatCountdown(minutesUntil(primaryGame.value, now.value))
    : ""
);

// From the cutoff onwards the seat is committed: the card stays up for the
// rest of the hour — including a "game's off" one — but without an exit.
const leavability = computed<Leavability>(() =>
  primaryGame.value
    ? getSlotLeavability(
        primaryGame.value,
        primaryGame.value.lateJoinCutoff,
        now.value
      )
    : { canLeave: true }
);

// The footer's leave press is down; the card shows the hold's wash.
const leaveHolding = ref(false);

// The hold completed: the card stays faded, and the button disabled, until the
// hub has moved on (to the deck, or to the next game). A failure fades it back.
const leaving = ref(false);

watch(
  () => primaryGame.value?.timeslotId,
  () => (leaving.value = false)
);

const handleLeave = () => {
  if (!primaryGame.value) return;
  leaving.value = true;
  leaveMutation.mutate(primaryGame.value.timeslotId, {
    onError: () => (leaving.value = false),
  });
};

// The browse deck (which normally keeps membership fresh) is not mounted in
// hub mode, so the hub listens for itself.
const invalidateJoinedSlots = () => {
  queryClient.invalidateQueries({ queryKey: ["joined-slots"] });
};

onMounted(() => {
  // The deck has left; whenever it returns it follows its query again.
  handingOver.value = false;
  socket.on(TIMESLOT_MEMBERSHIP_CHANGED_EVENT, invalidateJoinedSlots);
  socket.on(TIMESLOT_STATUS_CHANGED_EVENT, invalidateJoinedSlots);
});
onBeforeUnmount(() => {
  socket.off(TIMESLOT_MEMBERSHIP_CHANGED_EVENT, invalidateJoinedSlots);
  socket.off(TIMESLOT_STATUS_CHANGED_EVENT, invalidateJoinedSlots);
});
</script>

<style scoped>
/* ---- Card shell -------------------------------------------------------------
   One soft shadow lifts the card off the surface-50 page: separation, not a
   spotlight. Tinted emerald while the game is live. */
.hub-card {
  box-shadow: 0 8px 24px -12px rgba(15, 23, 42, 0.15);
}
.hub-card--live {
  box-shadow: 0 8px 24px -12px rgba(16, 185, 129, 0.28);
}

/* ---- Top glow ---------------------------------------------------------------
   A soft emerald halo from the top edge, a "matchday" moment on the app's
   light surface. Stronger while live. The hold-to-leave wash is HoldWash.vue. */
.hub-glow {
  background: radial-gradient(
    120% 100% at 50% 0%,
    rgba(16, 185, 129, 0.14) 0%,
    transparent 70%
  );
}
.hub-glow--live {
  background: radial-gradient(
    120% 100% at 50% 0%,
    rgba(16, 185, 129, 0.22) 0%,
    transparent 72%
  );
}
</style>
