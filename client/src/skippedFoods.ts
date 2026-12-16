/** Food ideas the user hid with "Not this". Stored only in this browser. */

export const SKIPPED_FOODS_STORAGE_KEY = "tastesync:skipped-foods";

/** Enough for every current recommendation, with room if the catalog grows. */
export const MAX_SKIPPED_FOODS = 60;

const FOOD_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isFoodId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && FOOD_ID.test(value);
}

export function loadSkippedFoodIds(): string[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(SKIPPED_FOODS_STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(saved)) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of saved) {
      if (!isFoodId(item) || seen.has(item)) continue;
      seen.add(item);
      ids.push(item);
      if (ids.length >= MAX_SKIPPED_FOODS) break;
    }
    return ids;
  } catch {
    return [];
  }
}

export function saveSkippedFoodIds(ids: readonly string[]): void {
  try {
    const unique = ids.filter((id, index) => isFoodId(id) && ids.indexOf(id) === index);
    window.localStorage.setItem(
      SKIPPED_FOODS_STORAGE_KEY,
      JSON.stringify(unique.slice(-MAX_SKIPPED_FOODS)),
    );
  } catch {
    // Hiding an idea is a convenience and must not block recommendations.
  }
}
