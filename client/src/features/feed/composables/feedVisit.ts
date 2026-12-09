import { ref } from "vue";

// FEED-16: goes up by one each time the nav's Feed button is tapped while
// already on the Feed.
export const feedRestarts = ref(0);
export const restartFeed = () => feedRestarts.value++;

// FEED-13: where the player was in the Feed when they opened a poster's
// profile, so coming back with the browser's Back lands on the same item.
interface FeedPlace {
  index: number;
  muted: boolean;
  profilePath: string;
}

let savedPlace: FeedPlace | null = null;

export const saveFeedPlace = (place: FeedPlace) => {
  savedPlace = place;
};

export const forgetFeedPlace = () => {
  savedPlace = null;
};

// The saved place, only if the player is coming back from that same profile.
// It's forgotten either way, so it's used at most once.
export const restoreFeedPlace = (cameBackFromPath: unknown) => {
  const isComingBack = savedPlace?.profilePath === cameBackFromPath;
  const place = isComingBack ? savedPlace : null;

  forgetFeedPlace();
  return place;
};
