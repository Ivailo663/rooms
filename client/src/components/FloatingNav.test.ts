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
import { feedRestarts } from "@/features/feed/composables/feedVisit";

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

  it("NAV-21: Feed is the bigger centre button, opens /feed and is current there", async () => {
    const { w, router } = await mountAt("/");
    const feed = w.get('a[aria-label="Feed"]');

    expect(feed.classes()).toContain("size-14");
    expect(w.get("button").classes()).not.toContain("size-14");
    expect(feed.attributes("aria-current")).toBeUndefined();

    await feed.trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("feed");
    expect(feed.attributes("aria-current")).toBe("page");
  });

  it("NAV-21: the Feed icon shimmers away from Feed and is plain on it", async () => {
    const { w, router } = await mountAt("/");
    const icon = () => w.get('a[aria-label="Feed"] [data-icon]');

    expect(icon().classes()).toContain("feed-neon");
    expect(w.find("#feed-neon").exists()).toBe(true);

    await router.push("/feed");
    await flushPromises();

    expect(icon().classes()).not.toContain("feed-neon");
    expect(w.find("#feed-neon").exists()).toBe(false);
  });

  it("NAV-23: three buttons, in order: play, Feed, profile", async () => {
    const { w } = await mountAt("/");
    const controls = w.findAll("a, button");

    expect(controls.map((c) => c.attributes("aria-label"))).toEqual([
      "Play",
      "Feed",
      "Your profile",
    ]);
    expect(w.get("nav div").element.children).toHaveLength(3);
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

  it("NAV-22: a manager on Home gets a Host / Play switch, the knob under the current view", async () => {
    manager.value = true;
    view.value = RoomView.Host;
    const { w, router } = await mountAt("/");
    const button = w.get("button");
    const knob = () => button.get("span");

    expect(button.attributes("aria-label")).toBe("Switch to Play");
    expect(
      button.findAll("[data-icon]").map((i) => i.attributes("data-icon"))
    ).toEqual(["monitor", "feature.ball"]);
    expect(knob().classes()).not.toContain("translate-x-full");

    await button.trigger("click");
    expect(view.value).toBe(RoomView.Play);
    await w.vm.$nextTick();
    expect(button.attributes("aria-label")).toBe("Switch to Host");
    expect(knob().classes()).toContain("translate-x-full");
    expect(router.currentRoute.value.name).toBe("home");

    await button.trigger("click");
    expect(view.value).toBe(RoomView.Host);
  });

  it("FEED-16: the Feed button restarts the feed only when already on it", async () => {
    const before = feedRestarts.value;
    const { w, router } = await mountAt("/");

    await w.get('a[aria-label="Feed"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("feed");
    expect(feedRestarts.value).toBe(before);

    await w.get('a[aria-label="Feed"]').trigger("click");
    await flushPromises();
    expect(feedRestarts.value).toBe(before + 1);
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

  it("NAV-22: off Home the manager's switch is grey, on Home it shows the primary colour", async () => {
    manager.value = true;
    view.value = RoomView.Host;
    const { w, router } = await mountAt("/feed");
    const html = () => w.get("button").html();

    expect(html()).not.toContain("text-primary-600");

    await router.push("/");
    await flushPromises();

    expect(html()).toContain("text-primary-600");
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
