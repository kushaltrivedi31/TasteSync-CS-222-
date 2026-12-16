interface DecisionToolsProps {
  /** False when every matching idea is hidden or filtered out. */
  canPick: boolean;
  hasPick: boolean;
  /** Ideas hidden by "Not this" that match the current dietary filter. */
  hiddenCount: number;
  pickedName: string | null;
  copyNotice: string | null;
  onPick: () => void;
  onShowHidden: () => void;
}

/**
 * Tools for the moment after three ideas appear and the user still hasn't
 * decided: hide one, or let TasteSync choose one at random.
 */
export function DecisionTools({
  canPick,
  hasPick,
  hiddenCount,
  pickedName,
  copyNotice,
  onPick,
  onShowHidden,
}: DecisionToolsProps) {
  return (
    <div className="decision-tools">
      <div className="decision-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={onPick}
          disabled={!canPick}
        >
          {hasPick ? "Pick again" : "Pick one for me"}
        </button>
        {hiddenCount > 0 && (
          <button type="button" className="button-text" onClick={onShowHidden}>
            Show hidden ideas ({hiddenCount})
          </button>
        )}
      </div>
      <p className="decision-note">
        Pick one chooses at random from the ideas still showing. Not this hides an idea in this
        browser until you show hidden ideas. Hiding an idea doesn&apos;t delete it.
      </p>
      <div role="status" className="decision-status">
        {pickedName && (
          <p>
            TasteSync picked <strong>{pickedName}</strong> at random from the ideas still showing.
          </p>
        )}
        {copyNotice && <p>{copyNotice}</p>}
      </div>
    </div>
  );
}
