import { describe, expect, it } from "vitest";
import { PRICE_LEVELS, type Place } from "../../shared/places";
import { formatRating, hasPlaceDetails, priceLabel, priceSymbol } from "../src/placeDetails";

const PLACE: Place = {
  id: "a",
  name: "Alpha",
  address: "1 A St",
  location: { lat: 40, lng: -88 },
  googleMapsUri: "https://maps.google.com/?cid=1",
};

describe("formatRating", () => {
  it("shows one decimal place and the number of ratings", () => {
    expect(formatRating(4, 1234)).toBe("Rated 4.0/5 from 1,234 Google ratings");
    expect(formatRating(4.5, 1)).toBe("Rated 4.5/5 from 1 Google rating");
  });

  it("leaves out the count when Google didn't send one", () => {
    expect(formatRating(3.8)).toBe("Rated 3.8/5 on Google");
  });
});

describe("price levels", () => {
  it("has a symbol and a spoken label for every level", () => {
    expect(PRICE_LEVELS.map(priceSymbol)).toEqual(["Free", "$", "$$", "$$$", "$$$$"]);
    expect(PRICE_LEVELS.map(priceLabel)).toEqual([
      "free",
      "inexpensive",
      "moderate",
      "expensive",
      "very expensive",
    ]);
  });
});

describe("hasPlaceDetails", () => {
  it("is false for a place with only the basic fields", () => {
    expect(hasPlaceDetails(PLACE)).toBe(false);
    expect(hasPlaceDetails({ ...PLACE, hours: [] })).toBe(false);
  });

  it.each([
    { rating: 4 },
    { priceLevel: "moderate" as const },
    { openNow: false },
    { hours: ["x"] },
  ])("is true when %j is present", (details) => {
    expect(hasPlaceDetails({ ...PLACE, ...details })).toBe(true);
  });
});
