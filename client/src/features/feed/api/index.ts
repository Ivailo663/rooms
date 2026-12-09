import { api } from "@/axios";
import type { FeedPage } from "@football/shared";

// No cursor starts a new visit; the cursor a page returns continues it.
export const getFeed = async (cursor?: string): Promise<FeedPage> => {
  const { data } = await api.get<FeedPage>("/feed", {
    params: cursor ? { cursor } : undefined,
  });

  return data;
};
