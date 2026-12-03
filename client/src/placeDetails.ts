import type { Place, PriceLevel } from "../../shared/places";

const PRICE_LEVEL_TEXT: Record<PriceLevel, { symbol: string; label: string }> = {
  free: { symbol: "Free", label: "free" },
  inexpensive: { symbol: "$", label: "inexpensive" },
  moderate: { symbol: "$$", label: "moderate" },
  expensive: { symbol: "$$$", label: "expensive" },
  "very-expensive": { symbol: "$$$$", label: "very expensive" },
};

/** The short "$$" form shown on screen. */
export function priceSymbol(level: PriceLevel): string {
  return PRICE_LEVEL_TEXT[level].symbol;
}

/** The spoken form, e.g. "moderate". */
export function priceLabel(level: PriceLevel): string {
  return PRICE_LEVEL_TEXT[level].label;
}

/** "Rated 4.5/5 from 1,234 Google ratings", or without the count if Google didn't send one. */
export function formatRating(rating: number, count?: number): string {
  const value = rating.toFixed(1);
  if (count === undefined) return `Rated ${value}/5 on Google`;
  const ratings = count === 1 ? "rating" : "ratings";
  return `Rated ${value}/5 from ${count.toLocaleString("en-US")} Google ${ratings}`;
}

/** True if Google sent any rating, price, or hours information for the place. */
export function hasPlaceDetails(place: Place): boolean {
  return (
    place.rating !== undefined ||
    place.priceLevel !== undefined ||
    place.openNow !== undefined ||
    (place.hours?.length ?? 0) > 0
  );
}
