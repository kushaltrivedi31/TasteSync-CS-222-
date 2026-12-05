import { describe, expect, it } from "vitest";
import {
  DIETARY_OPTIONS,
  MOODS,
  MOOD_SOURCES,
  isDietaryOption,
  isMood,
} from "../../shared/moods.js";
import { PRICE_LEVELS, isPriceLevel } from "../../shared/places.js";
import { CUISINE_TAGS, isCuisineTag } from "../../shared/restaurants.js";

/**
 * The shared type guards decide what both the client and the server accept
 * from storage, URLs, and API responses.
 */
describe("shared type guards", () => {
  const guards = [
    ["isMood", isMood, MOODS],
    ["isDietaryOption", isDietaryOption, DIETARY_OPTIONS],
    ["isCuisineTag", isCuisineTag, CUISINE_TAGS],
    ["isPriceLevel", isPriceLevel, PRICE_LEVELS],
  ] as const;

  it.each(guards)("%s accepts every known value", (_name, guard, values) => {
    for (const value of values) expect(guard(value)).toBe(true);
  });

  it.each(guards)("%s rejects unknown values and non-strings", (_name, guard, values) => {
    const known = values[0];
    for (const value of [
      "",
      "unknown",
      known.toUpperCase(),
      ` ${known}`,
      null,
      undefined,
      42,
      [known],
      { value: known },
    ]) {
      expect(guard(value)).toBe(false);
    }
  });

  it("lists the playlist description as a mood source alongside manual and quiz", () => {
    expect(MOOD_SOURCES).toEqual(["manual", "quiz", "playlist"]);
  });
});
