import { useEffect, useRef, useState } from "react";
import { MOOD_DETAILS, type Mood } from "../../../shared/moods";
import { QUIZ_QUESTIONS, scoreQuiz, type QuizAnswers, type QuizResult } from "../quiz/foodVibeQuiz";
import { SuggestionResult, type SuggestionConfirmation } from "./SuggestionResult";

/** "quiz" if the suggestion was confirmed as-is, "manual" if the user changed it. */
export type QuizConfirmation = SuggestionConfirmation;

interface FoodVibeQuizProps {
  onConfirm: (confirmation: QuizConfirmation) => void;
  /** True while recommendations for this quiz are loading. */
  isLoading?: boolean;
}

const TOTAL = QUIZ_QUESTIONS.length;

function label(mood: Mood): string {
  return MOOD_DETAILS[mood].label;
}

/**
 * A five-question quiz that suggests a food vibe (one of the five moods). The
 * user must confirm or change the suggestion before recommendations load.
 * Results are never saved; only the manual mood picker remembers a mood.
 */
export function FoodVibeQuiz({ onConfirm, isLoading = false }: FoodVibeQuizProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [showAnswerError, setShowAnswerError] = useState(false);
  // Increments for each new result so the result view starts fresh.
  const [attempt, setAttempt] = useState(0);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasInteracted = useRef(false);

  // Move focus to the new heading when the step changes (not on first render).
  useEffect(() => {
    if (hasInteracted.current) headingRef.current?.focus();
  }, [step, result]);

  const question = QUIZ_QUESTIONS[step]!;
  const selected = answers[question.id];
  const answeredCount = QUIZ_QUESTIONS.filter((q) => answers[q.id]).length;
  const errorId = `quiz-${question.id}-error`;

  function go(next: () => void) {
    hasInteracted.current = true;
    next();
  }

  function handleNext() {
    if (!selected) {
      setShowAnswerError(true);
      return;
    }
    setShowAnswerError(false);
    go(() => {
      if (step < TOTAL - 1) {
        setStep(step + 1);
      } else {
        setResult(scoreQuiz(answers));
        setAttempt((n) => n + 1);
      }
    });
  }

  function handleBack() {
    setShowAnswerError(false);
    go(() => {
      if (result) {
        setResult(null);
        setStep(TOTAL - 1);
      } else if (step > 0) {
        setStep(step - 1);
      }
    });
  }

  function handleRestart() {
    go(() => {
      setAnswers({});
      setResult(null);
      setStep(0);
      setShowAnswerError(false);
    });
  }

  if (result) {
    return (
      <SuggestionResult
        key={attempt}
        result={result}
        questions={QUIZ_QUESTIONS}
        confirmedSource="quiz"
        doneText="Quiz complete"
        heading={`Your food vibe: ${label(result.mood)}`}
        explanationLead="We matched you to"
        disclaimer={
          <>
            This is a playful food match based on your answers, not a read on how you actually feel.
            Change it if it doesn&apos;t fit.
          </>
        }
        pickerIdPrefix="quiz-mood"
        isLoading={isLoading}
        headingRef={headingRef}
        onConfirm={onConfirm}
        onBack={handleBack}
        onRestart={handleRestart}
        restartLabel="Restart quiz"
      />
    );
  }

  return (
    <div className="quiz">
      <div className="quiz-progress">
        <p className="quiz-progress-text" id="quiz-progress-label">
          Question {step + 1} of {TOTAL}
          <span className="visually-hidden">
            {" "}
            ({answeredCount} of {TOTAL} answered)
          </span>
        </p>
        <div
          className="quiz-progress-bar"
          role="progressbar"
          aria-labelledby="quiz-progress-label"
          aria-valuemin={1}
          aria-valuemax={TOTAL}
          aria-valuenow={step + 1}
        >
          <span style={{ width: `${((step + 1) / TOTAL) * 100}%` }} />
        </div>
      </div>

      <fieldset
        className="quiz-question"
        aria-describedby={showAnswerError ? errorId : undefined}
        aria-invalid={showAnswerError || undefined}
      >
        <legend className="quiz-legend">
          <span className="quiz-topic">{question.topic}</span>
          <span ref={headingRef} tabIndex={-1} className="quiz-heading">
            {question.prompt}
          </span>
        </legend>
        <div className="quiz-options">
          {question.options.map((option) => (
            <label key={option.id} className="quiz-option">
              <input
                className="quiz-input"
                type="radio"
                name={`quiz-${question.id}`}
                value={option.id}
                checked={selected === option.id}
                onChange={() => {
                  setAnswers((current) => ({ ...current, [question.id]: option.id }));
                  setShowAnswerError(false);
                }}
              />
              <span className="quiz-option-card">{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {showAnswerError && (
        <p id={errorId} className="field-error" role="alert">
          Choose an answer to continue.
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={handleBack}
          disabled={step === 0}
        >
          Back
        </button>
        <button type="button" className="button button-primary" onClick={handleNext}>
          {step === TOTAL - 1 ? "See my food vibe" : "Next"}
        </button>
        {answeredCount > 0 && (
          <button type="button" className="button button-text" onClick={handleRestart}>
            Restart quiz
          </button>
        )}
      </div>
    </div>
  );
}
