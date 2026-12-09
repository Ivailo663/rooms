# Feed

Code: [FeedView.vue](../../client/src/views/FeedView.vue). The feed is the
start of the app's social side: other players' photos and clips, reels-style,
one item per screen. Items are the profile media players already upload
([PROF-60](../player-profile.md)); the feed adds no new way to post.

Status: in progress (Feed v1, agreed 2026-12-08).

- **FEED-01** `/feed` is a signed-in page, opened by the nav's Feed button
  ([NAV-21](navigation.md)). A signed-out visitor goes to sign-in, as with
  other pages.

## The stream

- **FEED-10** The Feed fills the content area with one photo or clip at a
  time. Swiping up moves to the next item and swiping down to the previous
  one, following the finger and snapping to whole items, as in the profile
  viewer ([PROF-73](../player-profile.md)). On desktop the mouse wheel and
  the arrow keys do the same. The floating nav stays in place over it the
  whole time ([NAV-20](navigation.md)).
- **FEED-11** The stream holds every player's photos and clips except the
  viewer's own.
- **FEED-12** Items arrive a page at a time as the player swipes on, with no
  end-of-page step: the next ones are ready before the last loaded item is
  reached. Within one visit no item shows twice and none is skipped, even if
  someone posts meanwhile.
- **FEED-13** Each item shows who posted it: their picture (or initials,
  PROF-25) and name, small, over the bottom of the item and clear of the
  nav. Tapping either opens that player's profile. Going back from there
  lands on the same item, without reloading the stream.
- **FEED-14** When there's nothing to show (no other player has posted), the
  Feed says so, and offers "Add your first photo or clip", which opens the
  player's own profile ([PROF-74](../player-profile.md)).
- **FEED-15** Photos show the full-size copy and clips play in a loop while
  they're on screen; a clip that leaves the screen stops.
- **FEED-16** Tapping the nav's Feed button while already on the Feed goes
  back to the first item and starts again from the newest (FEED-44).

## Order

- **FEED-43** Newest first: each page carries on with the items posted
  before the last one shown.
- **FEED-44** Items posted during a visit don't appear in it. They show, on
  top, the next time the Feed starts from the top: reloading the page,
  arriving from elsewhere in the app, or tapping Feed while on it (FEED-16).
  Coming back from a poster's profile (FEED-13) is not a fresh start.

## Sound

- **FEED-20** Every visit to the Feed starts muted, and a small muted mark
  shows in the corner of a clip.
- **FEED-21** Tapping a clip turns sound on, for it and for every clip after
  it, until another tap turns it off, again for every clip after. Each tap
  briefly shows the new state in the middle, as in the profile viewer.
- **FEED-22** If the browser refuses sound (no recent tap), the clip plays
  muted and shows as muted, and the next tap turns sound on.

## Server

- **FEED-30** `GET /feed` returns, to any signed-in player, a page of media
  items from every account but the caller's, newest first (FEED-43), each
  with its poster's id, name and picture. The next page is asked for with
  what the previous page returned, and holds the items posted before the
  last one sent. Asking without it starts again from the newest. Signed
  out, it's 401.
- **FEED-31** A deleted item, or one from a deleted account
  ([PROF-64](../player-profile.md)), is never returned again.

## Later

Likes, comments, sharing and reporting (PROF-65), and a smarter order using
who you've played with, your city or what people watch (see PROF-77's open
question) are not part of v1. So is mixing the order per visit or spreading
one player's items apart: that needs each visit's order stored on the
server, which v1 doesn't have.

## Open questions

None.
