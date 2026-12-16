/**
 * Picks one item at random from a non-empty list.
 *
 * `random` matches `Math.random`: a number in [0, 1). Anything else
 * (missing, NaN, or out of range) falls back to the first item so a bad
 * random source still returns a choice.
 */
export function pickOne<T>(items: readonly T[], random: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  const raw = random();
  const index =
    Number.isFinite(raw) && raw >= 0 && raw < 1
      ? Math.min(items.length - 1, Math.floor(raw * items.length))
      : 0;
  return items[index] ?? null;
}

/** Short text for "Copy idea", suitable for pasting into a message. */
export function shareIdeaText(
  moodLabel: string,
  idea: { name: string; explanation: string },
): string {
  return `TasteSync idea for a ${moodLabel.toLowerCase()} mood: ${idea.name}. ${idea.explanation}`;
}
