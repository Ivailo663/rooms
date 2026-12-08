# Navigation (sidebar and mobile drawer)

Code: [App.vue](../../client/src/App.vue),
[AppSidebar.vue](../../client/src/components/AppSidebar.vue).

The main view stays light ([product.md](../product.md)): a small floating
nav at the bottom for the main places, and everything else in the sidebar,
which is a drawer on a phone.

- **NAV-01** On desktop, the sidebar starts expanded in Host view and
  collapsed in Play view. A manual toggle sticks until the view changes.
- **NAV-02** On a phone, the navigation drawer starts closed in every view,
  Host included, and opens only when the user opens it. Switching between
  Host and Play doesn't open it either.

- **NAV-16** An address the app doesn't know (`/xyz`, `/profiles` with no
  id) goes to Home, which shows what that user's Home shows. Never a blank
  page.

- **NAV-14** On a phone, picking "Host" or "Play" in the drawer switches the
  view and closes the drawer, as tapping a page link does. On desktop the
  sidebar stays as it is.

## Phone gestures

Native-app convention: a swipe from the left edge goes back, so the drawer
lives on the right.

- **NAV-10** On a phone, the drawer slides in from the right edge, on every
  page. A swipe from the right edge towards the left opens it, a swipe to the
  right across it closes it, and its handle sits on the right edge. The
  desktop sidebar stays on the left.
- **NAV-11** A swipe from the left edge towards the right goes back to the
  previous page. In a mobile browser, the browser's own back gesture does
  this and the app adds nothing, so a swipe never goes back twice. In the
  native app, where there's no browser gesture, the app does it
  ([APP-11](../native-app.md)). With nothing to go back to, nothing happens.
- **NAV-12** A page reached from another page (today: a player's profile,
  `/profiles/:id`) shows a small back arrow at the top left, floating over
  the page, never a bar. It goes back to the previous page, or home when the
  page was opened directly.
- **NAV-13** The phone drawer follows the finger while it's dragged, and on
  release it opens or closes by how far it moved or how fast it was flicked.
  A mostly vertical drag never moves it. Gesture detection comes from a
  maintained library (proposed: `@use-gesture/vanilla`), replacing the
  hand-written `useSwipe.ts`; the edge rules of NAV-10 and NAV-11 stay ours.
  `[deferred]`
- **NAV-15** The sidebar (and the phone drawer handle) never shows on the
  sign-in screen, including in the moment after signing in, before the app
  moves to Home.

## Floating nav

One small nav for the main places, the same on every page and every screen
size. The sidebar and the phone drawer stay as they are beside it.

- **NAV-20** Every signed-in page shows a floating nav at the bottom centre
  of the content area, on a phone and on desktop alike. It never shows on
  the sign-in screen or the terms gate (NAV-15, AUTH-24). It's a rounded,
  translucent "bubble" that floats clear of the screen's edges, over the
  page, not a bar across the bottom. On an iPhone it stays above the home
  indicator. On desktop it centres on the content area, not under the
  sidebar.
- **NAV-21** The centre button is Feed, the nav's main action: a primary
  circle, clearly bigger than the other buttons, that rises a little out of
  the bubble. It opens the Feed page ([FEED-01](feed.md)) and shows as the
  current place while that page is open. Away from Feed its icon shimmers
  with a slowly turning gradient; on Feed it is plain. With reduced motion
  the gradient holds still.
- **NAV-22** Left of Feed is the play button, icon only.
  - For a player it is "Play": it takes them back to playing, Home in Play
    view (their game's hub if they have one, else the deck), from any page.
  - For someone who manages a venue it is a two-sided Host / Play switch,
    with a knob under the current view. On Home a tap switches between Host
    and Play view. On any other page it takes them back Home in the view
    they were last in, without switching: from Feed after their hosted
    rooms, it lands on their hosted rooms. Off Home the switch is grey, with
    no primary colour, so it reads as "back", not as a switch about to flip.
- **NAV-23** The nav holds three buttons and nothing else: the play button
  on the left, Feed in the centre, the profile button on the right
  (NAV-26).
- **NAV-24** Every button works by tap, with a touch target of at least
  44px, and has an accessible name: "Feed", "Play", "Switch to Host" or
  "Switch to Play". The current place is announced as current.
- **NAV-26** The nav's rightmost button is the player's own profile, icon
  only, named "Your profile". It opens their `/profiles/:id`, the same page
  the sidebar avatar opens ([PROF-26](../player-profile.md)), and shows as
  the current place while it is open.
- **NAV-25** Page content runs on under the floating nav and shows through
  it: the deck's peeking card still runs to the screen's edge. Every page
  that scrolls ends with enough room that its last row can scroll clear of
  the nav, so nothing is ever stuck behind it.
