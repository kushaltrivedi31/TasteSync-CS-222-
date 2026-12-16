import { afterEach, describe, expect, it, vi } from "vitest";
import { pickOne, shareIdeaText } from "../src/pickRecommendation";
import {
  MAX_SKIPPED_FOODS,
  SKIPPED_FOODS_STORAGE_KEY,
  loadSkippedFoodIds,
  saveSkippedFoodIds,
} from "../src/skippedFoods";

describe("pickOne", () => {
  it("returns null for an empty list", () => {
    expect(pickOne([])).toBeNull();
  });

  it("uses the random value to choose an index", () => {
    const items = ["ramen", "mezze", "soup"];
    expect(pickOne(items, () => 0)).toBe("ramen");
    expect(pickOne(items, () => 0.34)).toBe("mezze");
    expect(pickOne(items, () => 0.999)).toBe("soup");
  });

  it("falls back to the first item when random is unusable", () => {
    const items = ["ramen", "mezze"];
    expect(pickOne(items, () => Number.NaN)).toBe("ramen");
    expect(pickOne(items, () => 1)).toBe("ramen");
    expect(pickOne(items, () => -0.2)).toBe("ramen");
  });

  it("can use Math.random", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect(pickOne(["a", "b"])).toBe("b");
  });
});

describe("shareIdeaText", () => {
  it("includes the mood, the food, and the reason", () => {
    expect(shareIdeaText("Calm", { name: "Ramen", explanation: "A warm bowl." })).toBe(
      "TasteSync idea for a calm mood: Ramen. A warm bowl.",
    );
  });
});

describe("skipped food ids", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("drops invalid, duplicate, and extra ids", () => {
    const tooMany = Array.from({ length: MAX_SKIPPED_FOODS + 5 }, (_, index) => `food-${index}`);
    window.localStorage.setItem(
      SKIPPED_FOODS_STORAGE_KEY,
      JSON.stringify(["calm-ramen", "calm-ramen", "Not an id", "", 3, ...tooMany]),
    );

    const loaded = loadSkippedFoodIds();
    expect(loaded[0]).toBe("calm-ramen");
    expect(loaded).toHaveLength(MAX_SKIPPED_FOODS);
    expect(loaded.filter((id) => id === "calm-ramen")).toHaveLength(1);
  });

  it("returns an empty list when storage is unusable", () => {
    window.localStorage.setItem(SKIPPED_FOODS_STORAGE_KEY, "{");
    expect(loadSkippedFoodIds()).toEqual([]);

    window.localStorage.setItem(SKIPPED_FOODS_STORAGE_KEY, JSON.stringify({ id: "calm-ramen" }));
    expect(loadSkippedFoodIds()).toEqual([]);

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadSkippedFoodIds()).toEqual([]);
  });

  it("saves unique valid ids and ignores storage failures", () => {
    saveSkippedFoodIds(["calm-ramen", "bad id", "calm-ramen", "upbeat-tacos"]);
    expect(JSON.parse(window.localStorage.getItem(SKIPPED_FOODS_STORAGE_KEY) ?? "[]")).toEqual([
      "calm-ramen",
      "upbeat-tacos",
    ]);

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => saveSkippedFoodIds(["calm-ramen"])).not.toThrow();
  });
});
