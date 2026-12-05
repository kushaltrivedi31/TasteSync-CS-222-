/**
 * Three quick questions where the user describes their own Spotify playlist.
 * Only these explicit answers are scored; TasteSync never reads the playlist,
 * its tracks, or any listening data.
 *
 * Scoring uses the same published rules as the food vibe quiz (scoreQuiz):
 * 1. Each answer gives 0–2 points to one or more moods (table below).
 * 2. The mood with the most points is suggested.
 * 3. Ties go to the tied mood that scored higher on the most recent question
 *    (Q3, then Q2, then Q1).
 * 4. If still tied, the earlier mood in MOODS order wins
 *    (upbeat, calm, stressed, low-energy, adventurous).
 *
 * | Answer            | Points                       |
 * | ----------------- | ---------------------------- |
 * | Relaxed           | calm 2, low-energy 2         |
 * | Balanced          | stressed 2, calm 1           |
 * | Energetic         | upbeat 2, adventurous 1      |
 * | Familiar favorites| low-energy 2, stressed 1     |
 * | A mix             | calm 1, upbeat 1             |
 * | New discoveries   | adventurous 2                |
 * | Comforting        | stressed 2, low-energy 1     |
 * | Refreshing        | upbeat 2, calm 1             |
 * | Adventurous       | adventurous 2                |
 */
import { scoreQuiz, type QuizAnswers, type QuizQuestion, type QuizResult } from "./foodVibeQuiz";

export const PLAYLIST_QUESTIONS: QuizQuestion[] = [
  {
    id: "playlist-energy",
    topic: "Energy",
    prompt: "How does your playlist feel?",
    options: [
      {
        id: "relaxed",
        label: "Relaxed",
        points: { calm: 2, "low-energy": 2 },
        reason: "described it as relaxed",
      },
      {
        id: "balanced",
        label: "Balanced",
        points: { stressed: 2, calm: 1 },
        reason: "described it as balanced",
      },
      {
        id: "energetic",
        label: "Energetic",
        points: { upbeat: 2, adventurous: 1 },
        reason: "described it as energetic",
      },
    ],
  },
  {
    id: "playlist-familiarity",
    topic: "Familiarity",
    prompt: "What's on it?",
    options: [
      {
        id: "familiar",
        label: "Familiar favorites",
        points: { "low-energy": 2, stressed: 1 },
        reason: "said it's full of familiar favorites",
      },
      {
        id: "mix",
        label: "A mix",
        points: { calm: 1, upbeat: 1 },
        reason: "said it's a mix of favorites and new finds",
      },
      {
        id: "new",
        label: "New discoveries",
        points: { adventurous: 2 },
        reason: "said it's full of new discoveries",
      },
    ],
  },
  {
    id: "playlist-feel",
    topic: "Feeling",
    prompt: "Which word fits it best?",
    options: [
      {
        id: "comforting",
        label: "Comforting",
        points: { stressed: 2, "low-energy": 1 },
        reason: "said it feels comforting",
      },
      {
        id: "refreshing",
        label: "Refreshing",
        points: { upbeat: 2, calm: 1 },
        reason: "said it feels refreshing",
      },
      {
        id: "adventurous",
        label: "Adventurous",
        points: { adventurous: 2 },
        reason: "said it feels adventurous",
      },
    ],
  },
];

/** Scores the playlist description. Throws if any question is unanswered. */
export function scorePlaylist(answers: QuizAnswers): QuizResult {
  return scoreQuiz(answers, PLAYLIST_QUESTIONS);
}
