import { DIETARY_OPTION_LABELS, type FoodRecommendation } from "../../../shared/moods";

interface RecommendationListProps {
  items: FoodRecommendation[];
  /** Id of the recommendation whose restaurants are currently shown. */
  activeId?: string;
  /** Id of the idea chosen by "Pick one for me", if it is still showing. */
  pickedId?: string;
  favoriteIds: ReadonlySet<string>;
  restaurantPanelId: string;
  onToggleFavorite: (item: FoodRecommendation) => void;
  onFindRestaurants: (item: FoodRecommendation) => void;
  onSkip: (item: FoodRecommendation) => void;
  onCopy: (item: FoodRecommendation) => void;
}

export function RecommendationList({
  items,
  activeId,
  pickedId,
  favoriteIds,
  restaurantPanelId,
  onToggleFavorite,
  onFindRestaurants,
  onSkip,
  onCopy,
}: RecommendationListProps) {
  return (
    <ol className="recommendation-list" aria-label="Food recommendations">
      {items.map((item, index) => {
        const isPicked = item.id === pickedId;
        return (
          <li
            key={item.id}
            className="recommendation-card"
            data-active={item.id === activeId ? "true" : undefined}
            data-picked={isPicked ? "true" : undefined}
          >
            <span className="recommendation-number" aria-hidden="true">
              {index + 1}
            </span>
            <h3 className="recommendation-name">
              {item.name}
              {isPicked && <span className="picked-badge">Picked for you</span>}
            </h3>
            <p className="recommendation-explanation">{item.explanation}</p>
            {item.dietaryOptions && item.dietaryOptions.length > 0 && (
              <p className="dietary-tags">
                Possible options:{" "}
                {item.dietaryOptions.map((option) => DIETARY_OPTION_LABELS[option]).join(", ")}
              </p>
            )}
            <div className="card-actions">
              <button
                type="button"
                className="button button-secondary button-small"
                aria-label={`${favoriteIds.has(item.id) ? "Remove" : "Save"} ${item.name} ${
                  favoriteIds.has(item.id) ? "from" : "as"
                } favorites`}
                aria-pressed={favoriteIds.has(item.id)}
                onClick={() => onToggleFavorite(item)}
              >
                {favoriteIds.has(item.id) ? "Remove favorite" : "Save favorite"}
              </button>
              <button
                type="button"
                className="button button-secondary button-small"
                aria-label={`Find restaurants for ${item.name}`}
                aria-controls={restaurantPanelId}
                onClick={() => onFindRestaurants(item)}
              >
                Find restaurants
              </button>
              <button
                type="button"
                className="button-text"
                aria-label={`Hide ${item.name}`}
                onClick={() => onSkip(item)}
              >
                Not this
              </button>
              <button
                type="button"
                className="button-text"
                aria-label={`Copy ${item.name} to share`}
                onClick={() => onCopy(item)}
              >
                Copy idea
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
