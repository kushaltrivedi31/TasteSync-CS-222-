import { useEffect, useRef, useState, type FormEvent } from "react";
import { MOOD_DETAILS, type Mood } from "../../../shared/moods";
import type { QuizAnswers, QuizResult } from "../quiz/foodVibeQuiz";
import { PLAYLIST_QUESTIONS, scorePlaylist } from "../quiz/playlistQuestions";
import { parsePlaylistLink, type SpotifyPlaylist } from "../spotify/playlistLink";
import { SuggestionResult, type SuggestionConfirmation } from "./SuggestionResult";

interface PlaylistVibeProps {
  onConfirm: (confirmation: SuggestionConfirmation) => void;
  /** True while recommendations for this playlist description are loading. */
  isLoading?: boolean;
  isActive?: boolean;
}

export const PLAYLIST_BASIS = "Food matches are based on how you describe your playlist.";

function label(mood: Mood): string {
  return MOOD_DETAILS[mood].label;
}

/**
 * "Bring your Spotify playlist": shows Spotify's own embed player for a shared
 * playlist link and asks three questions about it. Only the answers are
 * scored. The link is kept in memory, never sent to the TasteSync server, and
 * the playlist's contents are never read.
 */
export function PlaylistVibe({ onConfirm, isLoading = false, isActive = true }: PlaylistVibeProps) {
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<SpotifyPlaylist | null>(null);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [showAnswerError, setShowAnswerError] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const questionsHeadingRef = useRef<HTMLHeadingElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const focusTarget = useRef<"result" | "questions" | null>(null);

  useEffect(() => {
    if (focusTarget.current === "result") resultHeadingRef.current?.focus();
    if (focusTarget.current === "questions") questionsHeadingRef.current?.focus();
    focusTarget.current = null;
  }, [result]);

  const unanswered = PLAYLIST_QUESTIONS.filter((q) => !answers[q.id]);
  const answeredCount = PLAYLIST_QUESTIONS.length - unanswered.length;

  function handleShowPlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parsePlaylistLink(linkText);
    if (parsed.ok) {
      setPlaylist(parsed.playlist);
      setLinkError(null);
    } else {
      setPlaylist(null);
      setLinkError(parsed.message);
      linkInputRef.current?.focus();
    }
  }

  function removePlaylist() {
    setPlaylist(null);
    setLinkText("");
    setLinkError(null);
    linkInputRef.current?.focus();
  }

  function handleSeeVibe() {
    if (unanswered.length > 0) {
      setShowAnswerError(true);
      return;
    }
    setShowAnswerError(false);
    focusTarget.current = "result";
    setResult(scorePlaylist(answers));
    setAttempt((n) => n + 1);
  }

  function handleBack() {
    focusTarget.current = "questions";
    setResult(null);
  }

  function handleClearAnswers() {
    focusTarget.current = "questions";
    setAnswers({});
    setShowAnswerError(false);
    setResult(null);
    // When no result was showing, the effect won't run; focus directly.
    if (!result) questionsHeadingRef.current?.focus();
  }

  return (
    <div className="playlist">
      {!result && (
        <form className="playlist-link-form" onSubmit={handleShowPlaylist} noValidate>
          <label htmlFor="playlist-link" className="city-label">
            Spotify playlist link <span className="optional">(optional)</span>
          </label>
          <div className="city-row">
            <input
              id="playlist-link"
              ref={linkInputRef}
              className="text-input"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://open.spotify.com/playlist/…"
              value={linkText}
              onChange={(event) => setLinkText(event.target.value)}
              maxLength={300}
              aria-describedby={
                linkError ? "playlist-link-hint playlist-link-error" : "playlist-link-hint"
              }
              aria-invalid={linkError ? true : undefined}
            />
            <button type="submit" className="button button-secondary">
              Show playlist
            </button>
          </div>
          <p id="playlist-link-hint" className="city-hint">
            In Spotify, choose Share → Copy link to playlist. The link is only used to show
            Spotify&apos;s own player here. It isn&apos;t sent to TasteSync&apos;s server, and
            TasteSync doesn&apos;t read the songs.
          </p>
          {linkError && (
            <p id="playlist-link-error" className="field-error" role="alert">
              {linkError}
            </p>
          )}
        </form>
      )}

      {playlist && isActive && (
        <figure className="playlist-embed">
          <iframe
            key={playlist.id}
            title="Spotify player for your playlist"
            src={playlist.embedUrl}
            width="100%"
            height="352"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
          />
          <figcaption className="playlist-embed-note">
            If the player says the playlist isn&apos;t available, it may be private, deleted, or
            blocked where you are. Spotify decides what the player shows, and TasteSync can&apos;t
            check it. You can still describe the playlist below.{" "}
            <a href={playlist.openUrl} target="_blank" rel="noopener noreferrer">
              Open on Spotify
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            {!result && (
              <>
                {" · "}
                <button type="button" className="button-text" onClick={removePlaylist}>
                  Remove playlist
                </button>
              </>
            )}
          </figcaption>
        </figure>
      )}

      {result ? (
        <SuggestionResult
          key={attempt}
          result={result}
          questions={PLAYLIST_QUESTIONS}
          confirmedSource="playlist"
          doneText="Playlist described"
          heading={`Your playlist's food vibe: ${label(result.mood)}`}
          explanationLead="We matched your playlist to"
          disclaimer={
            <>
              {PLAYLIST_BASIS} TasteSync doesn&apos;t listen to or analyze it. Change the vibe if it
              doesn&apos;t fit.
            </>
          }
          pickerIdPrefix="playlist-mood"
          isLoading={isLoading}
          headingRef={resultHeadingRef}
          onConfirm={onConfirm}
          onBack={handleBack}
          onRestart={handleClearAnswers}
          restartLabel="Clear answers"
        />
      ) : (
        <div className="quiz">
          <h3 ref={questionsHeadingRef} tabIndex={-1} className="quiz-heading">
            Describe your playlist
          </h3>
          <p className="playlist-basis">
            <strong>{PLAYLIST_BASIS}</strong> Three quick questions; no link needed.
          </p>
          {PLAYLIST_QUESTIONS.map((question) => {
            const missing = showAnswerError && !answers[question.id];
            return (
              <fieldset
                key={question.id}
                className="quiz-question"
                aria-describedby={missing ? "playlist-answer-error" : undefined}
                aria-invalid={missing || undefined}
              >
                <legend className="quiz-legend">
                  <span className="quiz-topic">{question.topic}</span>
                  <span className="quiz-prompt">{question.prompt}</span>
                </legend>
                <div className="quiz-options quiz-options-row">
                  {question.options.map((option) => (
                    <label key={option.id} className="quiz-option">
                      <input
                        className="quiz-input"
                        type="radio"
                        name={question.id}
                        value={option.id}
                        checked={answers[question.id] === option.id}
                        onChange={() => {
                          setAnswers((current) => ({ ...current, [question.id]: option.id }));
                        }}
                      />
                      <span className="quiz-option-card">{option.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}

          {showAnswerError && unanswered.length > 0 && (
            <p id="playlist-answer-error" className="field-error" role="alert">
              Answer all three questions to continue.
            </p>
          )}

          <div className="actions">
            <button type="button" className="button button-primary" onClick={handleSeeVibe}>
              See my food vibe
            </button>
            {answeredCount > 0 && (
              <button type="button" className="button button-text" onClick={handleClearAnswers}>
                Clear answers
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
