import { describe, it, expect, vi, afterEach } from "vitest";
import { defineComponent, h, ref, nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

const rooms = ref<unknown[]>([]);

vi.mock("@/socket", () => ({ socket: { on: vi.fn(), off: vi.fn() } }));
vi.mock("@/composables/useActiveDay", () => ({
  useActiveDay: () => ref("mo"),
}));
vi.mock("../composables/queries", () => ({
  useGetPlayableRooms: () => ({ data: rooms }),
  useGetJoinedSlots: () => ({ data: ref([]) }),
}));
// The card is stubbed to show how many players its room has.
vi.mock("./PlayableRoomCard.vue", () => ({
  default: defineComponent({
    props: { room: { type: Object, required: true } },
    setup: (props) => () =>
      h(
        "p",
        { "data-card": "" },
        String((props.room as { players: number }).players)
      ),
  }),
}));

import PlayableRooms from "./PlayableRooms.vue";
import {
  useGameMode,
  returnToGame,
  handingOver,
} from "../composables/useGameMode";

let wrapper: VueWrapper | undefined;
const mountDeck = () =>
  mount(PlayableRooms, {
    props: { search: "" },
    global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] },
  });
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  // Leave the shared mode state as a fresh page would have it.
  useGameMode().browseGames();
});

describe("PlayableRooms hand-over", () => {
  it("CARD-33: once the hub is taking over, rooms that refetch with the new seat aren't drawn", async () => {
    rooms.value = [{ id: 1, players: 1 }];
    wrapper = mountDeck();
    expect(wrapper.get("[data-card]").text()).toBe("1");

    // A confirmed join: the hub is on its way, the deck is still fading out.
    returnToGame();
    rooms.value = [{ id: 1, players: 2 }];
    await nextTick();
    expect(wrapper.get("[data-card]").text()).toBe("1");
  });

  it("CARD-33: once the hub has taken over, a deck that returns follows the rooms again", async () => {
    rooms.value = [{ id: 1, players: 1 }];
    wrapper = mountDeck();
    returnToGame();
    rooms.value = [{ id: 1, players: 2 }];
    await nextTick();

    // The hub mounted (MyGameHub does this), then the last game was left and
    // a fresh deck came back without "More".
    handingOver.value = false;
    await nextTick();
    expect(wrapper.get("[data-card]").text()).toBe("2");

    rooms.value = [{ id: 1, players: 5 }];
    await nextTick();
    expect(wrapper.get("[data-card]").text()).toBe("5");
  });

  it("CARD-33: before any hand-over the deck follows the rooms", async () => {
    rooms.value = [{ id: 1, players: 1 }];
    wrapper = mountDeck();
    rooms.value = [{ id: 1, players: 3 }];
    await nextTick();
    expect(wrapper.get("[data-card]").text()).toBe("3");
  });
});
