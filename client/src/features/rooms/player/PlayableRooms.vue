<template>
  <div class="deck-scroll flex flex-col !gap-4 overflow-y-auto">
    <div
      v-for="room in roomList"
      :key="room.id"
      class="deck-item shrink-0 group"
    >
      <PlayableRoomCard :room="room" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, shallowRef, watch } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import { socket } from "@/socket";
import type {
  PlayableRoomResponse,
  TimeslotMembershipChangedPayload,
} from "@football/shared";
import { useGetPlayableRooms } from "../composables/queries";
import { useActiveDay } from "@/composables/useActiveDay";
import { handingOver } from "../composables/useGameMode";
import PlayableRoomCard from "./PlayableRoomCard.vue";

const TIMESLOT_MEMBERSHIP_CHANGED_EVENT = "timeslot-membership:changed";

// Comes from the header's search box, which nothing filters on yet — the prop
// is the already-wired half of that feature, not a value this deck reads.
defineProps<{ search: string }>();

const activeDay = useActiveDay();
const queryClient = useQueryClient();
const { data: liveRooms } = useGetPlayableRooms(activeDay);

// What the deck shows. It follows the query, except while the hub is taking
// over: a confirmed join refetches the rooms during the deck's exit fade, and
// drawing that would flash the new seat before the hub appears (CARD-33).
const roomList = shallowRef(liveRooms.value);
watch(
  [liveRooms, handingOver],
  ([rooms, leaving]) => {
    if (!leaving) roomList.value = rooms;
  },
  { immediate: true }
);

const handleMembershipChanged = ({
  timeslotId,
  players,
}: TimeslotMembershipChangedPayload) => {
  queryClient.setQueryData<PlayableRoomResponse[]>(
    ["playable-rooms", activeDay.value],
    (rooms) =>
      rooms?.map((room) => ({
        ...room,
        timeslots: room.timeslots.map((slot) =>
          slot.id === timeslotId ? { ...slot, players } : slot
        ),
      }))
  );
  // Membership changes (including redistribution) can add/remove the current
  // user's own slots — refresh the "your games" chip.
  queryClient.invalidateQueries({ queryKey: ["joined-slots"] });
};

onMounted(() =>
  socket.on(TIMESLOT_MEMBERSHIP_CHANGED_EVENT, handleMembershipChanged)
);
onBeforeUnmount(() =>
  socket.off(TIMESLOT_MEMBERSHIP_CHANGED_EVENT, handleMembershipChanged)
);
</script>

<style scoped>
.deck-scroll {
  scroll-snap-type: y mandatory;
  /* The status pill hangs half its height (~8px) above its card, and this
     scroller clips. Both paddings are that overhang plus slack: padding-top
     clears the pill on the first card, scroll-padding-top on every card the
     deck snaps to (CARD-03). */
  padding-top: 0.75rem;
  scroll-padding-top: 0.75rem;
  width: 100%;
  max-width: 42rem;
  margin: 0 auto;
  height: 100%;
  /* Caps the card (deck height - 3rem) near its content's natural height, so
     tall screens don't stretch it into empty space; the peek of the next card
     stays the same because it's measured from the deck, not the screen. */
  /* max-height: 38rem; */
  scrollbar-width: none;
}

@media (max-width: 640px) {
  .deck-scroll {
    max-width: 100%;
  }
}

.deck-scroll::-webkit-scrollbar {
  display: none;
}

/* The floating nav sits over the bottom of the deck (NAV-25). A card stops
   5.5rem short of the deck's bottom, so the nav covers the next card's peek
   and not this card's last line; the last card gets the same room after it so
   it can scroll clear. The deck itself still runs edge to edge. */
.deck-item {
  scroll-snap-align: start;
  height: calc(100% - 5.5rem);
  /* The least a card can be and still hold a tight header, the picker's floor
     and a declined slot's note under it (338px, see headerSize). On a screen
     shorter than that the card keeps this height and the deck scrolls to its
     bottom rather than the parts overlapping (CARD-06). */
  min-height: 21.25rem;
}

.deck-item:last-child {
  margin-bottom: 4.5rem;
}
</style>
