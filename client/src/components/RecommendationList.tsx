import { DIETARY_OPTION_LABELS, type FoodRecommendation } from "../../../shared/moods";

interface RecommendationListProps {
  items: FoodRecommendation[];
  /** Id of the recommendation whose restaurants are currently shown. */
  activeId?: string;
  favoriteIds: ReadonlySet<string>;
  restaurantPanelId: string;
  onToggleFavorite: (item: FoodRecommendation) => void;
  onFindRestaurants: (item: FoodRecommendation) => void;
}

export function RecommendationList({
  items,
  activeId,
  favoriteIds,
  restaurantPanelId,
  onToggleFavorite,
  onFindRestaurants,
}: RecommendationListProps) {
  return (
    <ol className="recommendation-list" aria-label="Food recommendations">
      {items.map((item, index) => (
        <li
          key={item.id}
          className="recommendation-card"
          data-active={item.id === activeId ? "true" : undefined}
        >
          <span className="recommendation-number" aria-hidden="true">
            {index + 1}
          </span>
          <h3 className="recommendation-name">{item.name}</h3>
          <p className="recommendation-explanation">{item.explanation}</p>
          {item.dietaryOptions && item.dietaryOptions.length > 0 && (
            <p className="dietary-tags">
              Possible options:{" "}
              {item.dietaryOptions.map((option) => DIETARY_OPTION_LABELS[option]).join(", ")}
            </p>
          )}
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
        </li>
      ))}
    </ol>
  );
}
