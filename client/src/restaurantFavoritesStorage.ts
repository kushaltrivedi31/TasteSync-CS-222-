import type { Place } from "../../shared/places";
import { isCuisineTag, type Restaurant } from "../../shared/restaurants";

export const RESTAURANT_FAVORITES_STORAGE_KEY = "tastesync:restaurant-favorites";

export type FavoriteRestaurant =
  { source: "demo"; restaurant: Restaurant } | { source: "google"; id: string };

export function restaurantFavoriteKey(source: FavoriteRestaurant["source"], id: string): string {
  return `${source}:${id}`;
}

function isDemoFavorite(value: unknown): value is Extract<FavoriteRestaurant, { source: "demo" }> {
  if (!value || typeof value !== "object") return false;
  const favorite = value as Record<string, unknown>;
  const restaurant = favorite.restaurant;
  if (!restaurant || typeof restaurant !== "object") return false;
  const item = restaurant as Record<string, unknown>;
  return (
    favorite.source === "demo" &&
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.address === "string" &&
    (item.city === "Champaign" || item.city === "Urbana") &&
    Array.isArray(item.cuisines) &&
    item.cuisines.every(isCuisineTag) &&
    Array.isArray(item.sources) &&
    item.sources.every(
      (source) =>
        source !== null &&
        typeof source === "object" &&
        typeof source.label === "string" &&
        typeof source.url === "string",
    )
  );
}

function isGoogleFavorite(
  value: unknown,
): value is Extract<FavoriteRestaurant, { source: "google" }> {
  if (!value || typeof value !== "object") return false;
  const favorite = value as Record<string, unknown>;
  return favorite.source === "google" && typeof favorite.id === "string" && favorite.id.length > 0;
}

export function loadFavoriteRestaurants(): FavoriteRestaurant[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(RESTAURANT_FAVORITES_STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(saved)) return [];
    const seen = new Set<string>();
    return saved.filter((item): item is FavoriteRestaurant => {
      if (!isDemoFavorite(item) && !isGoogleFavorite(item)) return false;
      const key =
        item.source === "demo"
          ? restaurantFavoriteKey(item.source, item.restaurant.id)
          : restaurantFavoriteKey(item.source, item.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveFavoriteRestaurants(favorites: FavoriteRestaurant[]): void {
  try {
    // Google Places content is temporary; persist only the place ID.
    const stored = favorites.map((favorite) =>
      favorite.source === "demo" ? favorite : { source: favorite.source, id: favorite.id },
    );
    window.localStorage.setItem(RESTAURANT_FAVORITES_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Favorites are a convenience and must not block restaurant search.
  }
}

export function favoriteFromPlace(place: Place): FavoriteRestaurant {
  return { source: "google", id: place.id };
}
