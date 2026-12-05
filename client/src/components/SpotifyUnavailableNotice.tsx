/**
 * Separates what TasteSync supports (showing a playlist you share and scoring
 * how you describe it) from what it doesn't do: automatically reading or
 * analyzing Spotify listening data to infer a mood. There is no connect button
 * because no Spotify account access is implemented (see README.md, "Spotify").
 */
export function SpotifyUnavailableNotice() {
  return (
    <aside className="integration-note" aria-labelledby="spotify-note-title">
      <div className="integration-note-header">
        <h4 id="spotify-note-title" className="integration-note-title">
          Automatic Spotify mood detection
        </h4>
        <span className="status-pill">Not available</span>
      </div>
      <p>
        TasteSync doesn&apos;t connect to your Spotify account, read your tracks or listening
        history, or guess your mood from music. Spotify&apos;s Developer Policy doesn&apos;t allow
        apps to analyze Spotify content to build a picture of a user, and the audio details that
        could make a guess meaningful aren&apos;t available to new apps.
      </p>
      <p>
        What you can do instead is above: share a playlist to play it here and describe it yourself.
        Your answers, not the music, decide the suggestion.
      </p>
      <p className="integration-note-source">
        Source:{" "}
        <a href="https://developer.spotify.com/policy" target="_blank" rel="noopener noreferrer">
          Spotify Developer Policy
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      </p>
    </aside>
  );
}
