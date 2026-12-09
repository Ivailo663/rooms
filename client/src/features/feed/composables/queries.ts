import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { getFeed } from "../api";

// FEED-12, FEED-44: nothing refetches behind the player's back, so new posts
// don't jump in mid-visit. Starting again from the newest removes the old
// query (see FeedView.vue).
export const useGetFeed = () => {
  const query = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) => getFeed(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const items = computed(() =>
    (query.data.value?.pages ?? []).flatMap((page) => page.items),
  );

  return { ...query, items };
};
