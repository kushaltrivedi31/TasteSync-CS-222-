import { isCuisineTag } from "../../shared/restaurants";
import {
  MOOD_SOURCES,
  isMood,
  type FoodRecommendation,
  type RecommendationResponse,
} from "../../shared/moods";

export const RECOMMENDATION_HISTORY_STORAGE_KEY = "tastesync:recommendation-history";
export const MAX_RECOMMENDATION_HISTORY = 5;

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

function isRecommendationResponse(value: unknown): value is RecommendationResponse {
  if (!value || typeof value !== "object") return false;
  const response = value as Record<string, unknown>;
  return (
    isMood(response.mood) &&
    typeof response.source === "string" &&
    (MOOD_SOURCES as readonly string[]).includes(response.source) &&
    Array.isArray(response.recommendations) &&
    response.recommendations.every(isFoodRecommendation)
  );
}

export function loadRecommendationHistory(): RecommendationResponse[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(RECOMMENDATION_HISTORY_STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(saved)) return [];
    return saved.filter(isRecommendationResponse).slice(0, MAX_RECOMMENDATION_HISTORY);
  } catch {
    return [];
  }
}

export function saveRecommendationHistory(history: RecommendationResponse[]): void {
  try {
    window.localStorage.setItem(
      RECOMMENDATION_HISTORY_STORAGE_KEY,
      JSON.stringify(history.slice(0, MAX_RECOMMENDATION_HISTORY)),
    );
  } catch {
    // History is a convenience and must not block recommendations.
  }
}
