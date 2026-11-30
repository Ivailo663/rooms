import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import FeedView from "./FeedView.vue";

describe("FeedView", () => {
  it("FEED-01: the page is titled Feed with one quiet coming-soon line, and nothing else", () => {
    const w = mount(FeedView);

    expect(w.get("h1").text()).toBe("Feed");
    expect(w.findAll("p")).toHaveLength(1);
    expect(w.get("p").text()).toBe("Coming soon");
    expect(w.findAll("button, a, input, img")).toHaveLength(0);
  });

  it("NAV-25: the page ends with room for the floating nav", () => {
    expect(mount(FeedView).get("div").classes()).toContain("!pb-24");
  });
});
