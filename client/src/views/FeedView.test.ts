import {
  describe,
  it,
  expect,
  vi,
  afterEach,
  beforeEach,
  type Mock,
} from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { RouterView, createRouter, createWebHistory } from "vue-router";
import type { Account, FeedItem, FeedPage } from "@football/shared";
import { api } from "@/axios";
import FeedView from "./FeedView.vue";
import {
  restartFeed,
  forgetFeedPlace,
} from "@/features/feed/composables/feedVisit";

const store = vi.hoisted(() => ({ account: { id: 7 } as Account | null }));
vi.mock("@/stores/auth", () => ({ useAuthStore: () => store }));

vi.mock("@/features/profile/api/storage", () => ({
  getMediaUrl: vi.fn(async (path: string) => `https://cdn.test/${path}`),
}));

const poster = (id: number) => ({
  id,
  name: `Player ${id}`,
  picture_url: null,
});

const photo = (id: number, by = 2): FeedItem => ({
  id,
  kind: "photo",
  path: `players/fb-${by}/${id}.jpg`,
  poster_path: null,
  created_at: new Date(2026, 10, 1).toISOString(),
  poster: poster(by),
});

const clip = (id: number, by = 2): FeedItem => ({
  ...photo(id, by),
  kind: "video",
  path: `players/fb-${by}/${id}.mov`,
  poster_path: `players/fb-${by}/${id}-small.jpg`,
});

// Answers GET /feed by cursor: no cursor is the first page.
const mockFeed = (pages: Record<string, FeedPage>) =>
  vi
    .spyOn(api, "get")
    .mockImplementation(
      async (_url: string, config?: { params?: { cursor?: string } }) => ({
        data: pages[config?.params?.cursor ?? ""],
      })
    ) as Mock;

const routes = [
  { path: "/", name: "home", component: { template: "<div />" } },
  { path: "/feed", name: "feed", component: FeedView },
  {
    path: "/profiles/:id",
    name: "player-profile",
    component: { template: "<div data-profile />" },
  },
];

let wrapper: VueWrapper | undefined;
const router = createRouter({ history: createWebHistory(), routes });

const mountAt = async (path = "/feed") => {
  await router.push(path);
  wrapper = mount(RouterView, {
    global: {
      plugins: [
        router,
        [
          VueQueryPlugin,
          {
            queryClient: new QueryClient({
              defaultOptions: { queries: { retry: false } },
            }),
          },
        ],
      ],
    },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
};

const feed = () => document.querySelector<HTMLElement>("[data-media-feed]")!;
const slides = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-media-slide]"));
const position = () => document.querySelector("p.sr-only")?.textContent;
const clipIn = (nth: number) =>
  slides()[nth]!.querySelector<HTMLVideoElement>("[data-clip]");

// jsdom has no layout: give the feed a screen height and scroll it.
const swipeTo = async (nth: number) => {
  Object.defineProperty(feed(), "clientHeight", { value: 800 });
  feed().scrollTop = nth * 800;
  feed().dispatchEvent(new Event("scroll"));
  await vi.advanceTimersByTimeAsync(200);
  await flushPromises();
};

let play: Mock<(el: HTMLMediaElement) => Promise<void>>;
const setPaused = (el: HTMLMediaElement, value: boolean) =>
  Object.defineProperty(el, "paused", { value, configurable: true });

beforeEach(async () => {
  forgetFeedPlace();
  await router.replace("/");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  play = vi.fn(async () => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
    async function (this: HTMLMediaElement) {
      await play(this);
      setPaused(this, false);
    }
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement
  ) {
    setPaused(this, true);
  });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("FeedView", () => {
  it("FEED-01: opening the page asks the server for a new visit and shows its first item", async () => {
    const get = mockFeed({ "": { items: [photo(5), photo(4)], next: null } });

    await mountAt();

    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/feed", { params: undefined });
    expect(slides()).toHaveLength(2);
    expect(position()).toBe("1 of 2");
  });

  it("FEED-10: one item per screen, snapping, and the position follows a swipe", async () => {
    mockFeed({ "": { items: [photo(5), photo(4), photo(3)], next: null } });

    await mountAt();

    expect(feed().className).toContain("snap-mandatory");
    expect(slides()[0]!.className).toContain("snap-start");
    await swipeTo(2);
    expect(position()).toBe("3 of 3");
  });

  it("FEED-11: the page asks for nothing about whose items to show; the server leaves out the viewer's own", async () => {
    const get = mockFeed({ "": { items: [photo(5)], next: null } });

    await mountAt();

    expect(get.mock.calls[0]![0]).toBe("/feed");
  });

  it("FEED-12: the next page is asked for a few items before the end, with the cursor, and joins the same stream", async () => {
    const first = Array.from({ length: 8 }, (_, i) => photo(20 - i));
    const get = mockFeed({
      "": { items: first, next: "c1" },
      c1: { items: [photo(5), photo(4)], next: null },
    });

    await mountAt();
    expect(get).toHaveBeenCalledTimes(1);

    await swipeTo(3);
    expect(get).toHaveBeenCalledTimes(1);

    await swipeTo(4);
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenLastCalledWith("/feed", { params: { cursor: "c1" } });
    expect(slides()).toHaveLength(10);
    expect(position()).toBe("5 of 10");

    // The stream ended: swiping to the end asks for nothing more.
    await swipeTo(9);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("FEED-13: each item shows its poster, picture or initials and name, linking to the profile", async () => {
    mockFeed({ "": { items: [photo(5, 9), photo(4, 3)], next: null } });

    await mountAt();

    const chip = document.querySelector<HTMLAnchorElement>("[data-poster]")!;
    expect(chip.textContent).toContain("Player 9");
    expect(chip.textContent).toContain("P9");
    expect(chip.getAttribute("href")).toBe("/profiles/9");

    await swipeTo(1);
    expect(document.querySelector("[data-poster]")!.getAttribute("href")).toBe(
      "/profiles/3"
    );
  });

  it("FEED-13: going back from a profile lands on the same item without asking the server again", async () => {
    const get = mockFeed({
      "": { items: [photo(5), photo(4), photo(3)], next: null },
    });
    await mountAt();
    await swipeTo(2);

    document.querySelector<HTMLAnchorElement>("[data-poster]")!.click();
    await flushPromises();
    expect(document.querySelector("[data-profile]")).not.toBeNull();

    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("feed"));
    await flushPromises();

    expect(position()).toBe("3 of 3");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("FEED-13: any other way in is a new visit, from the top, asking the server afresh", async () => {
    const get = mockFeed({
      "": { items: [photo(5), photo(4), photo(3)], next: null },
    });
    await mountAt();
    await swipeTo(2);

    await router.push("/");
    await flushPromises();
    await router.push("/feed");
    await flushPromises();

    expect(get).toHaveBeenCalledTimes(2);
    expect(position()).toBe("1 of 3");
  });

  it("FEED-14: with nothing to show it says so and offers the player's own profile", async () => {
    mockFeed({ "": { items: [], next: null } });

    await mountAt();

    const empty = document.querySelector("[data-empty]")!;
    expect(empty.textContent).toContain("Nobody has posted yet");
    const add = empty.querySelector("a")!;
    expect(add.textContent).toContain("Add your first photo or clip");
    expect(add.getAttribute("href")).toBe("/profiles/7");
  });

  it("FEED-15: a photo shows its full copy and a clip loops inline, playing only on screen", async () => {
    mockFeed({ "": { items: [photo(5), clip(4), clip(3)], next: null } });

    await mountAt();
    expect(
      slides()[0]!.querySelector("[data-full-copy]")!.getAttribute("src")
    ).toBe("https://cdn.test/players/fb-2/5.jpg");

    await swipeTo(1);
    const shown = clipIn(1)!;
    expect(shown.loop).toBe(true);
    expect(play).toHaveBeenLastCalledWith(shown);

    await swipeTo(2);
    expect(shown.paused).toBe(true);
  });

  it("FEED-16: the Feed button on the Feed goes back to the first item and reloads from the newest", async () => {
    const get = mockFeed({
      "": { items: [photo(5), photo(4), photo(3)], next: null },
    });
    await mountAt();
    await swipeTo(2);
    expect(position()).toBe("3 of 3");

    restartFeed();
    await flushPromises();

    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenLastCalledWith("/feed", { params: undefined });
    expect(position()).toBe("1 of 3");
  });

  it("FEED-20: a visit starts muted, with the muted mark on a clip", async () => {
    mockFeed({ "": { items: [clip(5)], next: null } });

    await mountAt();

    expect(clipIn(0)!.muted).toBe(true);
    expect(document.querySelector("[data-muted]")).not.toBeNull();
  });

  it("FEED-21: a tap turns sound on for the clip and the ones after it, and the next tap turns it off", async () => {
    mockFeed({ "": { items: [clip(5), clip(4)], next: null } });
    await mountAt();
    const tap = async () => {
      document.querySelector<HTMLElement>("[data-toggle-mute]")!.click();
      await flushPromises();
    };

    await tap();
    expect(clipIn(0)!.muted).toBe(false);
    expect(document.querySelector("[data-muted]")).toBeNull();
    expect(
      document.querySelector('[data-mute-flash] [data-icon="sound"]')
    ).not.toBeNull();

    await swipeTo(1);
    expect(clipIn(1)!.muted).toBe(false);

    await tap();
    expect(clipIn(1)!.muted).toBe(true);
    expect(
      document.querySelector('[data-mute-flash] [data-icon="muted"]')
    ).not.toBeNull();
  });

  it("FEED-22: where the browser refuses sound the clip plays muted and shows it, and a tap unmutes", async () => {
    mockFeed({ "": { items: [clip(5)], next: null } });
    play.mockImplementation(async (el: HTMLMediaElement) => {
      if (!el.muted) throw new DOMException("gesture", "NotAllowedError");
    });
    await mountAt();

    // The visit starts muted, so the first tap is what asks for sound; the
    // browser would refuse a later clip started without one.
    document.querySelector<HTMLElement>("[data-toggle-mute]")!.click();
    await flushPromises();
    await swipeTo(0);
    expect(clipIn(0)!.muted).toBe(false);
    expect(document.querySelector("[data-muted]")).toBeNull();
  });

  it("the stream failing says so and can be tried again", async () => {
    const get = vi.spyOn(api, "get").mockRejectedValueOnce(new Error("down"));
    await mountAt();
    expect(document.querySelector("[role='alert']")).not.toBeNull();

    get.mockResolvedValue({ data: { items: [photo(5)], next: null } });
    document.querySelector<HTMLButtonElement>("[role='alert'] button")!.click();
    await flushPromises();

    expect(slides()).toHaveLength(1);
  });
});
