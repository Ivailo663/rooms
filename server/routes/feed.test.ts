import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

type Row = {
  id: number;
  kind: "photo" | "video";
  path: string;
  poster_path: string | null;
  created_at: Date;
  account: { id: number; name: string; picture_url: string | null };
};

const { prisma, rows } = vi.hoisted(() => ({
  prisma: {
    account: { findUnique: vi.fn() },
    media: { findMany: vi.fn() },
  },
  // The media table as the mocked findMany sees it.
  rows: [] as Row[],
}));

vi.mock("../prisma.js", () => ({ default: prisma }));
vi.mock("../firebase.js", () => ({
  default: { auth: () => ({ verifyIdToken: vi.fn() }) },
}));

import { Role } from "../../packages/shared/index.js";
import type { FeedPage } from "../../packages/shared/index.js";
import { createFakeApp } from "../testing/fakeApp.js";
import { FEED_PAGE_SIZE, registerFeedRoutes } from "./feed.js";
import {
  AUTHENTICATED_PATHS,
  verifyFirebaseToken,
} from "../middleware/verifyFirebaseToken.js";
import type { AppError } from "../utils/http.js";

const { app, handlers } = createFakeApp();
registerFeedRoutes(app);

const ME = 7;
const NOW = Date.now();
const HOUR = 60 * 60 * 1000;

const row = (id: number, poster: number, ageMs: number): Row => ({
  id,
  kind: id % 2 ? "photo" : "video",
  path: `players/u${poster}/${id}`,
  poster_path: null,
  created_at: new Date(NOW - ageMs),
  account: { id: poster, name: `P${poster}`, picture_url: null },
});

const call = async (query: Record<string, unknown> = {}) => {
  const send = vi.fn();
  const next = vi.fn();
  await handlers.get("GET /feed")!(
    { params: {}, body: {}, query } as never,
    { locals: { user: { uid: "me" } }, send } as never,
    next,
  );
  return {
    page: send.mock.calls[0]?.[0] as FeedPage | undefined,
    error: next.mock.calls[0]?.[0],
  };
};

// Pages through one whole visit, the way the client does.
const visit = async (): Promise<number[]> => {
  const ids: number[] = [];
  let cursor: string | null | undefined;
  do {
    const { page, error } = await call(cursor ? { cursor } : {});
    expect(error).toBeUndefined();
    ids.push(...page!.items.map((item) => item.id));
    cursor = page!.next;
  } while (cursor);
  return ids;
};

beforeEach(() => {
  vi.clearAllMocks();
  rows.length = 0;
  prisma.account.findUnique.mockResolvedValue({
    id: ME,
    name: "Me",
    role: Role.player,
  });
  // Runs the route's query over `rows` (filter, newest first, page size), so
  // tests can post and delete between pages.
  prisma.media.findMany.mockImplementation(({ where, take }) => {
    const isPostedBeforeLastItem = (r: Row) =>
      !where.OR ||
      r.created_at < where.OR[0].created_at.lt ||
      (r.created_at.getTime() === where.OR[1].created_at.getTime() &&
        r.id < where.OR[1].id.lt);

    const matching = rows
      .filter((r) => r.account.id !== where.accountId.not)
      .filter(isPostedBeforeLastItem)
      .sort(
        (a, b) =>
          b.created_at.getTime() - a.created_at.getTime() || b.id - a.id,
      );

    return Promise.resolve(matching.slice(0, take));
  });
});

describe("GET /feed", () => {
  it("FEED-30: /feed is behind sign-in", () => {
    expect(AUTHENTICATED_PATHS).toContain("/feed");
  });

  describe("signed out", () => {
    const server = express();
    server.use(AUTHENTICATED_PATHS, verifyFirebaseToken);
    server.get("/feed", (_req, res) => {
      res.send("reached");
    });
    server.use(
      (error: AppError, _req: Request, res: Response, _next: NextFunction) => {
        res.status(error.status ?? 500).send(error.message);
      },
    );
    let listening: Server;
    let base: string;

    beforeAll(async () => {
      listening = server.listen(0);
      await new Promise((resolve) => listening.once("listening", resolve));
      base = `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
    });
    afterAll(() => {
      listening.close();
    });

    it("FEED-30: without a token it's 401", async () => {
      const res = await fetch(`${base}/feed`);
      expect(res.status).toBe(401);
    });
  });

  it("FEED-30: a page carries each item with its poster's id, name and picture", async () => {
    rows.push({
      ...row(1, 2, HOUR),
      poster_path: "players/u2/1_400",
      account: { id: 2, name: "Ana", picture_url: "https://pic/ana" },
    });

    const { page } = await call();

    expect(page).toEqual({
      items: [
        {
          id: 1,
          kind: "photo",
          path: "players/u2/1",
          poster_path: "players/u2/1_400",
          created_at: new Date(NOW - HOUR).toISOString(),
          poster: { id: 2, name: "Ana", picture_url: "https://pic/ana" },
        },
      ],
      next: null,
    });
  });

  it("FEED-11: the caller's own items are never in the stream", async () => {
    rows.push(row(1, ME, HOUR), row(2, 2, HOUR), row(3, ME, 2 * HOUR));

    const ids = await visit();

    expect(ids).toEqual([2]);
    expect(prisma.media.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ accountId: { not: ME } }),
      }),
    );
  });

  it("FEED-14: with nothing to show, the page is empty and there is no next", async () => {
    expect(await call()).toEqual({
      page: { items: [], next: null },
      error: undefined,
    });
  });

  it("FEED-30: pages hold a dozen items, and next is null on the last one", async () => {
    for (let id = 1; id <= 30; id++) rows.push(row(id, id % 5, id * HOUR));

    const first = await call();
    const second = await call({ cursor: first.page!.next });
    const third = await call({ cursor: second.page!.next });

    expect(first.page!.items).toHaveLength(FEED_PAGE_SIZE);
    expect(second.page!.items).toHaveLength(FEED_PAGE_SIZE);
    expect(third.page!.items).toHaveLength(30 - 2 * FEED_PAGE_SIZE);
    expect(first.page!.next).toEqual(expect.any(String));
    expect(third.page!.next).toBeNull();
  });

  it("FEED-43: a whole visit is newest first, each item exactly once", async () => {
    // Older ids are newer posts here, so id order and post order disagree.
    for (let id = 1; id <= 40; id++) rows.push(row(id, id % 4, id * 3 * HOUR));

    const ids = await visit();

    expect(ids).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it("FEED-12: items posted at the same moment are neither skipped nor repeated across pages", async () => {
    for (let id = 1; id <= 30; id++) rows.push(row(id, id % 3, HOUR));

    const ids = await visit();

    expect(ids).toEqual(Array.from({ length: 30 }, (_, i) => 30 - i));
  });

  it("FEED-44: an item posted during the visit doesn't show, but tops the next fresh start", async () => {
    for (let id = 1; id <= 20; id++) rows.push(row(id, id % 3, id * HOUR));

    const first = await call();
    rows.push(row(99, 1, 0)); // posted after the first page was sent
    const second = await call({ cursor: first.page!.next });

    const ids = [...first.page!.items, ...second.page!.items].map((i) => i.id);
    expect(ids).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));

    const freshStart = await call();
    expect(freshStart.page!.items[0].id).toBe(99);
  });

  it("FEED-31: an item deleted mid-visit is never returned", async () => {
    for (let id = 1; id <= 24; id++) rows.push(row(id, id % 3, id * HOUR));

    const first = await call();
    const coming = FEED_PAGE_SIZE + 3; // an item on the next page
    remove((r) => r.id === coming);
    const second = await call({ cursor: first.page!.next });

    expect(second.page!.items).toHaveLength(24 - FEED_PAGE_SIZE - 1);
    expect(second.page!.items.map((i) => i.id)).not.toContain(coming);
  });

  it("FEED-31: a deleted account's items stop coming, even when the last one shown was theirs", async () => {
    for (let id = 1; id <= 24; id++)
      rows.push(row(id, (id % 3) + 1, id * HOUR));

    const first = await call();
    const gone = first.page!.items[FEED_PAGE_SIZE - 1].poster.id;
    remove((r) => r.account.id === gone);
    const second = await call({ cursor: first.page!.next });

    expect(second.page!.items.length).toBeGreaterThan(0);
    expect(second.page!.items.map((i) => i.poster.id)).not.toContain(gone);
  });

  it.each([
    ["not numbers", "a-b"],
    ["empty", ""],
    ["a list", ["a", "b"]],
    ["missing the id", `${NOW}`],
    ["a negative time", `-${NOW}-1`],
    ["a fraction", `${NOW}-1.5`],
  ])("FEED-30: a cursor that is %s is 400", async (_, cursor) => {
    const { error } = await call({ cursor });

    expect(error.status).toBe(400);
    expect(prisma.media.findMany).not.toHaveBeenCalled();
  });
});

const remove = (match: (r: Row) => boolean) => {
  for (let i = rows.length - 1; i >= 0; i--) {
    if (match(rows[i])) rows.splice(i, 1);
  }
};
