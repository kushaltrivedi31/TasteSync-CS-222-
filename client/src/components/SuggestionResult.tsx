import { useState, type ReactNode, type Ref } from "react";
import { MOOD_DETAILS, type Mood, type MoodSource } from "../../../shared/moods";
import { joinReasons, type QuizQuestion, type QuizResult } from "../quiz/foodVibeQuiz";
import { MoodPicker } from "./MoodPicker";

/** What the user decided after seeing a suggested food vibe. */
export interface SuggestionConfirmation {
  mood: Mood;
  /** The suggestion's own source if confirmed as-is, "manual" if the user changed it. */
  source: MoodSource;
  suggestedMood: Mood;
}

interface SuggestionResultProps {
  result: QuizResult;
  /** The questions that produced the result, used to name the tie-breaking question. */
  questions: QuizQuestion[];
  /** Source reported when the suggestion is confirmed unchanged. */
  confirmedSource: Exclude<MoodSource, "manual">;
  /** Short status line above the heading, e.g. "Quiz complete". */
  doneText: string;
  heading: string;
  /** Leads into the explanation, e.g. "We matched you to". */
  explanationLead: string;
  disclaimer: ReactNode;
  /** Unique prefix for the "change it" mood picker. */
  pickerIdPrefix: string;
  isLoading: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onConfirm: (confirmation: SuggestionConfirmation) => void;
  onBack: () => void;
  onRestart: () => void;
  restartLabel: string;
}

function label(mood: Mood): string {
  return MOOD_DETAILS[mood].label;
}

/**
 * Shows a suggested food vibe with the reasons behind it, and lets the user
 * confirm it or pick a different one before any recommendations load.
 * Mount it with a new `key` for each new result so its choices start fresh.
 */
export function SuggestionResult({
  result,
  questions,
  confirmedSource,
  doneText,
  heading,
  explanationLead,
  disclaimer,
  pickerIdPrefix,
  isLoading,
  headingRef,
  onConfirm,
  onBack,
  onRestart,
  restartLabel,
}: SuggestionResultProps) {
  const [changing, setChanging] = useState(false);
  const [chosenMood, setChosenMood] = useState<Mood>(result.mood);
  const changed = chosenMood !== result.mood;
  const decidingQuestion = questions.find((q) => q.id === result.tieBreak?.decidedBy);

  return (
    <div className="quiz">
      <p className="quiz-progress-text">{doneText}</p>
      <h3 ref={headingRef} tabIndex={-1} className="quiz-heading">
        {heading}
      </h3>
      <p className="quiz-explanation">
        {explanationLead} <strong>{label(result.mood)}</strong> because you{" "}
        {joinReasons(result.reasons)}.
      </p>
      {result.tieBreak && (
        <p className="quiz-tiebreak">
          {result.tieBreak.tiedMoods.map(label).join(" and ")} scored the same.{" "}
          {decidingQuestion
            ? `Your answer to “${decidingQuestion.prompt}” settled it.`
            : "We used TasteSync's standard mood order to settle it."}
        </p>
      )}
      <p className="quiz-disclaimer">{disclaimer}</p>

      {changing && (
        <MoodPicker
          idPrefix={pickerIdPrefix}
          legend="Pick a different vibe"
          selectedMood={chosenMood}
          onChange={setChosenMood}
        />
      )}

      {changed && (
        <p className="selection-note">
          Suggested: <strong>{label(result.mood)}</strong> · You picked:{" "}
          <strong>{label(chosenMood)}</strong>
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="button button-primary"
          disabled={isLoading}
          onClick={() =>
            onConfirm({
              mood: chosenMood,
              source: changed ? "manual" : confirmedSource,
              suggestedMood: result.mood,
            })
          }
        >
          {isLoading ? "Finding food…" : `Get ${label(chosenMood)} food ideas`}
        </button>
        {!changing && (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setChanging(true)}
          >
            Choose a different vibe
          </button>
        )}
        <button type="button" className="button button-secondary" onClick={onBack}>
          Back to my answers
        </button>
        <button type="button" className="button button-text" onClick={onRestart}>
          {restartLabel}
        </button>
      </div>
    </div>
  );
}
