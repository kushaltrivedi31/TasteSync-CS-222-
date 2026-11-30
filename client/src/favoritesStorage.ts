import { isCuisineTag } from "../../shared/restaurants";
import type { FoodRecommendation } from "../../shared/moods";

export const FAVORITES_STORAGE_KEY = "tastesync:favorites";

function isFoodRecommendation(value: unknown): value is FoodRecommendation {
  if (!value || typeof value !== "object") return false;
  const recommendation = value as Record<string, unknown>;
  return (
    typeof recommendation.id === "string" &&
    typeof recommendation.name === "string" &&
    typeof recommendation.explanation === "string" &&
    isCuisineTag(recommendation.cuisine)
  );
}

export function loadFavoriteRecommendations(): FoodRecommendation[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    const seen = new Set<string>();
    return saved.filter((item): item is FoodRecommendation => {
      if (!isFoodRecommendation(item) || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveFavoriteRecommendations(favorites: FoodRecommendation[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // Favorites are a convenience and must not block recommendations.
  }
}
