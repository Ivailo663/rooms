import type { Application, RequestHandler } from "express";
import prisma from "../prisma.js";
import { getCurrentAccount } from "../currentAccount.js";
import { asyncHandler, createHttpError } from "../utils/http.js";
import type { AuthenticatedLocals } from "../types/auth.js";
import {
  Role,
  type FeedItem,
  type FeedPage,
} from "../../packages/shared/index.js";
import { createGuardedRoutes } from "../utils/guardedRoutes.js";
import { MEDIA_SELECT, toMediaItem } from "./media.js";

export const FEED_PAGE_SIZE = 12;

// Where the previous page ended: the last item's post time and id.
// Sent to the client as "postedAtMs-id".
interface LastItemShown {
  postedAt: Date;
  mediaId: number;
}

const parseCursor = (cursor: unknown): LastItemShown => {
  const parts = typeof cursor === "string" ? cursor.split("-") : [];
  const [postedAtMs, mediaId] = parts.map(Number);

  const isValid =
    parts.length === 2 &&
    Number.isSafeInteger(postedAtMs) &&
    Number.isSafeInteger(mediaId) &&
    postedAtMs >= 0 &&
    mediaId >= 1;

  if (!isValid) {
    throw createHttpError(400, "cursor is not valid");
  }

  return { postedAt: new Date(postedAtMs), mediaId };
};

// FEED-30, FEED-43, FEED-44. No cursor: the newest page. With a cursor: the
// page of items posted before the last one shown. Items with the same post
// time are told apart by id, so none is skipped or shown twice (FEED-12).
const getFeed: RequestHandler = asyncHandler(async (req, res) => {
  const { uid } = (res.locals as AuthenticatedLocals).user;
  const viewer = await getCurrentAccount(uid);

  const lastItemShown =
    req.query.cursor === undefined ? null : parseCursor(req.query.cursor);

  const postedBeforeLastItem = lastItemShown
    ? {
        OR: [
          { created_at: { lt: lastItemShown.postedAt } },
          {
            created_at: lastItemShown.postedAt,
            id: { lt: lastItemShown.mediaId },
          },
        ],
      }
    : {};

  // One extra row tells us whether there is another page after this one.
  const media = await prisma.media.findMany({
    where: { accountId: { not: viewer.id }, ...postedBeforeLastItem },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: FEED_PAGE_SIZE + 1,
    select: {
      ...MEDIA_SELECT,
      account: { select: { id: true, name: true, picture_url: true } },
    },
  });

  const hasNextPage = media.length > FEED_PAGE_SIZE;
  const pageMedia = media.slice(0, FEED_PAGE_SIZE);

  const items: FeedItem[] = pageMedia.map(({ account: poster, ...item }) => ({
    ...toMediaItem(item),
    poster,
  }));

  const lastMedia = pageMedia[pageMedia.length - 1];
  const next = hasNextPage
    ? `${lastMedia.created_at.getTime()}-${lastMedia.id}`
    : null;

  res.send({ items, next } satisfies FeedPage);
});

export const registerFeedRoutes = (app: Application): void => {
  const routes = createGuardedRoutes(app);

  routes.get("/feed", Role.player, getFeed);
};
