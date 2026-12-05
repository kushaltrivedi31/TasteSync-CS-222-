import { describe, expect, it } from "vitest";
import { MOODS, type Mood } from "../../shared/moods";
import { PLAYLIST_QUESTIONS, scorePlaylist } from "../src/quiz/playlistQuestions";

const [energy, familiarity, feel] = PLAYLIST_QUESTIONS.map((q) => q.id) as [string, string, string];

function answers(e: string, f: string, w: string) {
  return { [energy]: e, [familiarity]: f, [feel]: w };
}

describe("playlist description scoring", () => {
  it("asks exactly the three documented questions with the documented options", () => {
    expect(PLAYLIST_QUESTIONS.map((q) => q.options.map((o) => o.label))).toEqual([
      ["Relaxed", "Balanced", "Energetic"],
      ["Familiar favorites", "A mix", "New discoveries"],
      ["Comforting", "Refreshing", "Adventurous"],
    ]);
  });

  it("gives every answer 0–2 points per mood", () => {
    for (const option of PLAYLIST_QUESTIONS.flatMap((q) => q.options)) {
      for (const points of Object.values(option.points)) {
        expect(points).toBeGreaterThanOrEqual(0);
        expect(points).toBeLessThanOrEqual(2);
      }
    }
  });

  it.each([
    ["relaxed", "familiar", "comforting", "low-energy"],
    ["relaxed", "mix", "refreshing", "calm"],
    ["balanced", "familiar", "comforting", "stressed"],
    ["energetic", "mix", "refreshing", "upbeat"],
    ["energetic", "new", "adventurous", "adventurous"],
  ] as const)("%s + %s + %s suggests %s", (e, f, w, mood) => {
    expect(scorePlaylist(answers(e, f, w)).mood).toBe(mood);
  });

  it("can suggest every mood, and every combination gives the same answer each time", () => {
    const reached = new Set<Mood>();
    for (const e of PLAYLIST_QUESTIONS[0]!.options) {
      for (const f of PLAYLIST_QUESTIONS[1]!.options) {
        for (const w of PLAYLIST_QUESTIONS[2]!.options) {
          const first = scorePlaylist(answers(e.id, f.id, w.id));
          expect(scorePlaylist(answers(e.id, f.id, w.id))).toEqual(first);
          reached.add(first.mood);
        }
      }
    }
    expect([...reached].sort()).toEqual([...MOODS].sort());
  });

  it("explains the suggestion using only the user's own descriptions", () => {
    const result = scorePlaylist(answers("relaxed", "mix", "refreshing"));
    expect(result.scores).toEqual({
      upbeat: 3,
      calm: 4,
      stressed: 0,
      "low-energy": 2,
      adventurous: 0,
    });
    expect(result.reasons).toEqual([
      "described it as relaxed",
      "said it's a mix of favorites and new finds",
      "said it feels refreshing",
    ]);
    expect(result.tieBreak).toBeUndefined();
  });

  it("breaks a tie with the most recent question first", () => {
    // Relaxed + A mix + Comforting: calm 3, low-energy 3. Comforting gives low-energy more.
    const result = scorePlaylist(answers("relaxed", "mix", "comforting"));
    expect(result.mood).toBe("low-energy");
    expect(result.tieBreak).toEqual({ tiedMoods: ["calm", "low-energy"], decidedBy: feel });
  });

  it("settles three-way and two-way ties with the same rule", () => {
    // Balanced + A mix + Adventurous: calm 2, stressed 2, adventurous 2.
    // Q3 favors adventurous outright.
    expect(scorePlaylist(answers("balanced", "mix", "adventurous")).tieBreak).toEqual({
      tiedMoods: ["calm", "stressed", "adventurous"],
      decidedBy: feel,
    });
    // Energetic + Familiar + Comforting: stressed 3, low-energy 3. Q3 favors stressed.
    expect(scorePlaylist(answers("energetic", "familiar", "comforting")).mood).toBe("stressed");
  });

  it("refuses to score an incomplete description", () => {
    expect(() => scorePlaylist({ [energy]: "relaxed" })).toThrow(/has not been answered/);
  });
});
