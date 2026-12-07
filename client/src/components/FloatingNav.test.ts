import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ref } from "vue";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createRouter, createMemoryHistory } from "vue-router";
import { RoomView } from "@/constants";

const manager = vi.hoisted(() => ({ value: false }));
vi.mock("@/stores/role", () => ({
  useRoleStore: () => ({ can: () => manager.value }),
  Cap: { rooms: { create: "rooms.create" } },
}));

vi.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ account: { id: 7 } }),
}));

const view = ref<RoomView>(RoomView.Play);
vi.mock("@/composables/useRoomView", () => ({ useRoomView: () => view }));

const game = vi.hoisted(() => ({
  hasGame: { value: false },
  returnToGame: vi.fn(),
}));
vi.mock("@/features/rooms/composables/useGameMode", () => ({
  useGameMode: () => game,
}));

import FloatingNav from "./FloatingNav.vue";

const Blank = { template: "<div />" };
let wrapper: VueWrapper | undefined;

const mountAt = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "home", component: Blank },
      { path: "/feed", name: "feed", component: Blank },
      { path: "/settings", name: "settings", component: Blank },
      { path: "/profiles/:id", name: "player-profile", component: Blank },
    ],
  });
  await router.push(path);
  wrapper = mount(FloatingNav, { global: { plugins: [router] } });
  return { w: wrapper, router };
};

beforeEach(() => {
  manager.value = false;
  view.value = RoomView.Play;
  game.hasGame = { value: false };
  game.returnToGame.mockReset();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("FloatingNav", () => {
  it("NAV-26: the profile button opens your own /profiles/:id and is current there", async () => {
    const { w, router } = await mountAt("/");
    const profile = w.get('[aria-label="Your profile"]');

    expect(profile.attributes("href")).toBe("/profiles/7");
    expect(profile.attributes("aria-current")).toBeUndefined();

    await profile.trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/profiles/7");
    expect(profile.attributes("aria-current")).toBe("page");
  });

  it("NAV-26: someone else's profile isn't marked current", async () => {
    const { w } = await mountAt("/profiles/9");

    expect(
      w.get('[aria-label="Your profile"]').attributes("aria-current")
    ).toBeUndefined();
  });

  it("NAV-20: a floating bubble centred in its column and above the home indicator", async () => {
    const { w } = await mountAt("/");
    const nav = w.get("nav");

    expect(nav.classes()).toEqual(
      expect.arrayContaining([
        "absolute",
        "inset-x-0",
        "bottom-0",
        "justify-center",
      ])
    );
    expect(nav.classes().join(" ")).toContain("env(safe-area-inset-bottom)");
    const bubble = nav.get("div");
    expect(bubble.classes()).toEqual(
      expect.arrayContaining(["rounded-full", "backdrop-blur-2xl"])
    );
  });

  it("NAV-21: Feed is the first button, with the bigger icon, opens /feed and is current there", async () => {
    const { w, router } = await mountAt("/");
    const feed = w.get('a[aria-label="Feed"]');

    expect(w.get("nav div").element.firstElementChild).toBe(feed.element);
    expect(feed.get("[data-icon]").classes()).toContain("text-2xl");
    expect(w.get("button [data-icon]").classes()).not.toContain("text-2xl");
    expect(feed.attributes("aria-current")).toBeUndefined();

    await feed.trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("feed");
    expect(feed.attributes("aria-current")).toBe("page");
  });

  it("NAV-23: Feed and the play button are the only two buttons, nothing left of Feed", async () => {
    const { w } = await mountAt("/");

    expect(w.findAll("a, button")).toHaveLength(2);
    expect(w.get("nav div").element.children).toHaveLength(2);
  });

  it("NAV-22: for a player the button is Play and goes Home from any page", async () => {
    const { w, router } = await mountAt("/feed");
    const play = w.get("button");

    expect(play.attributes("aria-label")).toBe("Play");
    expect(play.get("[data-icon]").attributes("data-icon")).toBe("play");

    await play.trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("home");
  });

  it("NAV-22: a player with a game is sent back to its hub", async () => {
    game.hasGame = { value: true };
    const { w } = await mountAt("/feed");

    await w.get("button").trigger("click");

    expect(game.returnToGame).toHaveBeenCalledTimes(1);
  });

  it("NAV-22: a player with no game never calls returnToGame, so the deck is never frozen", async () => {
    const { w } = await mountAt("/feed");

    await w.get("button").trigger("click");
    await flushPromises();

    expect(game.returnToGame).not.toHaveBeenCalled();
  });

  it("NAV-22: a manager on Home switches between Host and Play, with the sidebar's icons and words", async () => {
    manager.value = true;
    view.value = RoomView.Host;
    const { w, router } = await mountAt("/");
    const button = w.get("button");

    expect(button.attributes("aria-label")).toBe("Switch to Play");
    expect(button.get("[data-icon]").attributes("data-icon")).toBe(
      "switchToPlay"
    );

    await button.trigger("click");
    expect(view.value).toBe(RoomView.Play);
    await w.vm.$nextTick();
    expect(button.attributes("aria-label")).toBe("Switch to Host");
    expect(button.get("[data-icon]").attributes("data-icon")).toBe("play");
    expect(router.currentRoute.value.name).toBe("home");

    await button.trigger("click");
    expect(view.value).toBe(RoomView.Host);
  });

  it("NAV-22: a manager off Home goes back Home in the view they were in, without switching", async () => {
    manager.value = true;
    view.value = RoomView.Host;
    const { w, router } = await mountAt("/feed");

    await w.get("button").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("home");
    expect(view.value).toBe(RoomView.Host);
    expect(game.returnToGame).not.toHaveBeenCalled();
  });

  it("NAV-24: every button is at least 44px, has a name, and the current place is announced", async () => {
    const { w } = await mountAt("/");

    const feed = w.get("a");
    const play = w.get("button");
    expect(feed.classes()).toContain("size-14");
    expect(play.classes()).toContain("size-11");
    expect(feed.attributes("aria-label")).toBe("Feed");
    expect(play.attributes("aria-label")).toBe("Play");
    expect(play.attributes("aria-current")).toBe("page");
  });

  it("NAV-24: off Home the play button isn't announced as current", async () => {
    const { w } = await mountAt("/settings");

    expect(w.get("button").attributes("aria-current")).toBeUndefined();
  });
});
