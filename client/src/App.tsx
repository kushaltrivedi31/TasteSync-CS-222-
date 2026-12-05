import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  MOOD_DETAILS,
  DIETARY_OPTION_LABELS,
  isDietaryOption,
  type FoodRecommendation,
  type DietaryOption,
  type Mood,
  type MoodSource,
  type RecommendationResponse,
} from "../../shared/moods";
import { DEFAULT_CITY_INPUT, DEMO_AREA } from "../../shared/restaurants";
import { RecommendationError, fetchRecommendations } from "./api";
import { FoodVibeQuiz } from "./components/FoodVibeQuiz";
import { MoodPicker } from "./components/MoodPicker";
import { PlaylistVibe } from "./components/PlaylistVibe";
import { RecommendationList } from "./components/RecommendationList";
import { RestaurantPanel } from "./components/RestaurantPanel";
import { SpotifyUnavailableNotice } from "./components/SpotifyUnavailableNotice";
import type { SuggestionConfirmation } from "./components/SuggestionResult";
import { LocationError, getCurrentLocation } from "./geolocation";
import { loadFavoriteRecommendations, saveFavoriteRecommendations } from "./favoritesStorage";
import { loadSelectedMood, saveSelectedMood } from "./moodStorage";
import {
  loadRecommendationHistory,
  MAX_RECOMMENDATION_HISTORY,
  saveRecommendationHistory,
} from "./recommendationHistory";
import { useRestaurantSearch, type RestaurantWhere } from "./useRestaurantSearch";

/** Which guided flow suggested a mood. */
type SuggestionFlow = "quiz" | "playlist";

/** How the mood for a request was chosen. */
interface MoodChoice {
  mood: Mood;
  source: MoodSource;
  /** Set when the quiz or the playlist questions suggested a mood (confirmed or changed). */
  suggestion?: { mood: Mood; from: SuggestionFlow };
}

/**
 * The state of the most recent request. Each state that shows results or a
 * message carries the choice it belongs to, so results are always labeled with
 * the mood (and source) that produced them.
 */
type RequestState =
  | { status: "idle" }
  | { status: "loading"; choice: MoodChoice }
  | { status: "success"; choice: MoodChoice; result: RecommendationResponse }
  | { status: "error"; choice: MoodChoice; message: string };

type StartMode = "manual" | SuggestionFlow;
type RestaurantSource = "google" | "demo";

const VALIDATION_ERROR_ID = "mood-error";
const RESTAURANT_PANEL_ID = "restaurant-panel";

function moodLabel(mood: Mood): string {
  return MOOD_DETAILS[mood].label;
}

function sourceTag(choice: MoodChoice): string {
  if (choice.source === "quiz") return "Mood from the food vibe quiz";
  if (choice.source === "playlist") return "Mood from how you described your playlist";
  if (choice.suggestion) {
    const suggester = choice.suggestion.from === "quiz" ? "quiz" : "playlist answers";
    return `Mood chosen manually (${suggester} suggested ${moodLabel(choice.suggestion.mood)})`;
  }
  return "Mood chosen manually";
}

export function App() {
  const [mode, setMode] = useState<StartMode>("manual");
  // Restore only the last manual selection; recommendations are fetched when the user asks.
  const [selectedMood, setSelectedMood] = useState<Mood | null>(loadSelectedMood);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });
  const [showValidation, setShowValidation] = useState(false);
  const [favorites, setFavorites] = useState<FoodRecommendation[]>(loadFavoriteRecommendations);
  const [history, setHistory] = useState<RecommendationResponse[]>(loadRecommendationHistory);
  const [dietaryFilter, setDietaryFilter] = useState<DietaryOption | "all">("all");

  const [restaurantSource, setRestaurantSource] = useState<RestaurantSource>("google");
  const [city, setCity] = useState(DEFAULT_CITY_INPUT);
  // The browser position is kept in memory only, and only after "Use my location".
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [searchNearMe, setSearchNearMe] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const restaurants = useRestaurantSearch();
  const favoriteIds = new Set(favorites.map((favorite) => favorite.id));
  const visibleRecommendations =
    request.status === "success"
      ? request.result.recommendations.filter(
          (item) => dietaryFilter === "all" || item.dietaryOptions?.includes(dietaryFilter),
        )
      : [];

  const controllerRef = useRef<AbortController | null>(null);
  const pickerRef = useRef<HTMLFieldSetElement>(null);
  const restaurantPanelRef = useRef<HTMLElement>(null);

  // Cancel any in-flight request if the app unmounts.
  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(() => saveRecommendationHistory(history), [history]);

  async function loadRecommendations(choice: MoodChoice) {
    // Only the latest request may update the screen; cancel older ones.
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    // Restaurant results belong to the old recommendations.
    restaurants.reset();

    setRequest({ status: "loading", choice });
    try {
      const result = await fetchRecommendations(choice.mood, controller.signal, choice.source);
      if (controllerRef.current !== controller) return;
      setRequest({ status: "success", choice, result });
      setHistory((previous) => [result, ...previous].slice(0, MAX_RECOMMENDATION_HISTORY));
    } catch (error) {
      if (controllerRef.current !== controller) return;
      const message =
        error instanceof RecommendationError
          ? error.message
          : "Something went wrong while loading recommendations. Please try again.";
      setRequest({ status: "error", choice, message });
    }
  }

  function toggleFavorite(item: FoodRecommendation) {
    const next = favoriteIds.has(item.id)
      ? favorites.filter((favorite) => favorite.id !== item.id)
      : [...favorites, item];
    setFavorites(next);
    saveFavoriteRecommendations(next);
  }

  function clearFavorites() {
    setFavorites([]);
    saveFavoriteRecommendations([]);
  }

  function clearRecommendationHistory() {
    setHistory([]);
  }

  function handleDietaryFilterChange(value: string) {
    const nextFilter = value === "all" ? "all" : isDietaryOption(value) ? value : "all";
    setDietaryFilter(nextFilter);
    const activeSearch = restaurants.state;
    if (
      activeSearch.status !== "idle" &&
      nextFilter !== "all" &&
      !activeSearch.target.recommendation.dietaryOptions?.includes(nextFilter)
    ) {
      restaurants.reset();
    }
  }

  function focusPicker() {
    const fieldset = pickerRef.current;
    const radio =
      fieldset?.querySelector<HTMLInputElement>("input[type=radio]:checked") ??
      fieldset?.querySelector<HTMLInputElement>("input[type=radio]");
    radio?.focus();
    fieldset?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMood) {
      setShowValidation(true);
      focusPicker();
      return;
    }
    void loadRecommendations({ mood: selectedMood, source: "manual" });
  }

  function handleMoodChange(mood: Mood) {
    setSelectedMood(mood);
    saveSelectedMood(mood);
    setShowValidation(false);
  }

  function handleSuggestionConfirm(
    from: SuggestionFlow,
    { mood, source, suggestedMood }: SuggestionConfirmation,
  ) {
    // Quiz and playlist choices are never saved as the remembered manual mood.
    void loadRecommendations({ mood, source, suggestion: { mood: suggestedMood, from } });
  }

  function chooseDifferentMood() {
    if (mode === "manual") {
      focusPicker();
      return;
    }
    // Wait for the manual panel to be shown before focusing it.
    setMode("manual");
    requestAnimationFrame(focusPicker);
  }

  function currentWhere(
    overrides: Partial<{ source: RestaurantSource; city: string }> = {},
  ): RestaurantWhere {
    const source = overrides.source ?? restaurantSource;
    const cityText = overrides.city ?? city;
    if (source === "demo") return { source: "demo", city: cityText };
    if (searchNearMe && position && overrides.city === undefined) {
      return { source: "google", area: { kind: "coordinates", ...position } };
    }
    return { source: "google", area: { kind: "city", city: cityText } };
  }

  function findRestaurants(recommendation: FoodRecommendation, where = currentWhere()) {
    void restaurants.search(recommendation, where);
    // Bring the results into view (they appear below the cards on small screens).
    requestAnimationFrame(() =>
      restaurantPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  }

  function handleCitySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const restaurantState = restaurants.state;
    if (restaurantState.status !== "idle") {
      findRestaurants(restaurantState.target.recommendation);
    }
  }

  async function handleUseMyLocation() {
    setLocating(true);
    setLocationError(null);
    try {
      const coords = await getCurrentLocation();
      setPosition(coords);
      setSearchNearMe(true);
      const restaurantState = restaurants.state;
      if (restaurantState.status !== "idle") {
        findRestaurants(restaurantState.target.recommendation, {
          source: "google",
          area: { kind: "coordinates", ...coords },
        });
      }
    } catch (error) {
      setSearchNearMe(false);
      setLocationError(
        error instanceof LocationError
          ? error.message
          : "Your location isn't available right now. Enter a city instead.",
      );
    } finally {
      setLocating(false);
    }
  }

  function switchToDemoArea(recommendation: FoodRecommendation) {
    setRestaurantSource("demo");
    setCity(DEFAULT_CITY_INPUT);
    setSearchNearMe(false);
    findRestaurants(recommendation, { source: "demo", city: DEFAULT_CITY_INPUT });
  }

  const restaurantState = restaurants.state;
  const activeChoice = request.status === "idle" ? null : request.choice;
  const selectionDiffers =
    mode === "manual" &&
    activeChoice !== null &&
    selectedMood !== null &&
    selectedMood !== activeChoice.mood;
  const isLoading = request.status === "loading";
  const isLoadingSelected =
    isLoading && request.choice.suggestion === undefined && request.choice.mood === selectedMood;
  const loadingFlow = isLoading ? request.choice.suggestion?.from : undefined;
  const nearMeActive = restaurantSource === "google" && searchNearMe && position !== null;

  return (
    <div className="page">
      <header className="site-header">
        <p className="brand">
          Taste<span className="brand-accent">Sync</span>
        </p>
        <h1 className="headline">Not sure what to eat? Start with how you feel.</h1>
        <p className="intro">
          Pick your mood, take a quick music quiz, or describe a Spotify playlist to find your food
          vibe. TasteSync suggests three kinds of food that fit, with a quick reason for each.
          They&apos;re curated ideas to help you decide faster, not nutrition advice.
        </p>
      </header>

      <main className="content">
        <section className="panel" aria-labelledby="start-title">
          <h2 id="start-title" className="section-title">
            How do you want to start?
          </h2>
          <div className="start-choices" role="group" aria-labelledby="start-title">
            <button
              type="button"
              className="start-choice"
              aria-pressed={mode === "manual"}
              onClick={() => setMode("manual")}
            >
              <span className="start-choice-title">Pick your mood</span>
              <span className="start-choice-text">Choose one of five moods yourself.</span>
            </button>
            <button
              type="button"
              className="start-choice"
              aria-pressed={mode === "quiz"}
              onClick={() => setMode("quiz")}
            >
              <span className="start-choice-title">Find your food vibe</span>
              <span className="start-choice-text">
                Answer five quick music questions and we&apos;ll suggest one.
              </span>
            </button>
            <button
              type="button"
              className="start-choice"
              aria-pressed={mode === "playlist"}
              onClick={() => setMode("playlist")}
            >
              <span className="start-choice-title">Bring your Spotify playlist</span>
              <span className="start-choice-text">
                Share a playlist link and describe it in three quick questions.
              </span>
            </button>
          </div>

          <div className="start-panel" hidden={mode !== "manual"}>
            <form onSubmit={handleSubmit} noValidate>
              <MoodPicker
                ref={pickerRef}
                selectedMood={selectedMood}
                onChange={handleMoodChange}
                errorId={showValidation ? VALIDATION_ERROR_ID : undefined}
              />
              {showValidation && (
                <p id={VALIDATION_ERROR_ID} className="field-error" role="alert">
                  Choose a mood first, then ask for recommendations.
                </p>
              )}
              <div className="actions">
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={isLoadingSelected}
                >
                  {isLoadingSelected ? "Finding food…" : "Get recommendations"}
                </button>
              </div>
            </form>
          </div>

          <div className="start-panel" hidden={mode !== "quiz"}>
            <h3 className="visually-hidden">Food vibe quiz</h3>
            <FoodVibeQuiz
              onConfirm={(confirmation) => handleSuggestionConfirm("quiz", confirmation)}
              isLoading={loadingFlow === "quiz"}
            />
          </div>

          <div className="start-panel" hidden={mode !== "playlist"}>
            <h3 className="visually-hidden">Bring your Spotify playlist</h3>
            <PlaylistVibe
              onConfirm={(confirmation) => handleSuggestionConfirm("playlist", confirmation)}
              isLoading={loadingFlow === "playlist"}
            />
            <SpotifyUnavailableNotice />
          </div>
        </section>

        <section className="panel results" aria-labelledby="results-title" aria-busy={isLoading}>
          <h2 id="results-title" className="section-title">
            {request.status === "success"
              ? `Ideas for when you're feeling ${moodLabel(request.result.mood).toLowerCase()}`
              : "Your recommendations"}
          </h2>

          <div role="status" className="status-region">
            {request.status === "idle" && (
              <p className="placeholder">
                Choose a mood, finish the quiz, or describe a playlist above to see three food
                ideas.
              </p>
            )}

            {request.status === "loading" && (
              <p className="loading">
                <span className="spinner" aria-hidden="true" />
                Finding ideas for when you&apos;re feeling{" "}
                {moodLabel(request.choice.mood).toLowerCase()}…
              </p>
            )}

            {request.status === "success" && (
              <p className="result-meta">
                <span className="mood-tag">{moodLabel(request.result.mood)}</span>
                <span className="source-tag">{sourceTag(request.choice)}</span>
              </p>
            )}
          </div>

          {request.status === "error" && (
            <div className="error-box" role="alert">
              <p className="error-title">
                Couldn&apos;t load recommendations for “{moodLabel(request.choice.mood)}”.
              </p>
              <p>{request.message}</p>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void loadRecommendations(request.choice)}
              >
                Try again
              </button>
            </div>
          )}

          {request.status === "success" && (
            <>
              {history.length > 0 && (
                <details className="history-section">
                  <summary>Recent recommendations ({history.length})</summary>
                  <ol className="history-list" aria-label="Recent recommendations">
                    {history.map((entry, index) => (
                      <li key={`${entry.mood}-${index}`}>
                        <strong>{moodLabel(entry.mood)}:</strong>{" "}
                        {entry.recommendations.map((item) => item.name).join(", ")}
                      </li>
                    ))}
                  </ol>
                  <button
                    type="button"
                    className="button-text"
                    onClick={clearRecommendationHistory}
                  >
                    Clear history
                  </button>
                </details>
              )}
              {favorites.length > 0 && (
                <section className="favorites-section" aria-labelledby="favorites-title">
                  <div className="favorites-header">
                    <h3 id="favorites-title">Saved favorites</h3>
                    <button type="button" className="button-text" onClick={clearFavorites}>
                      Clear all favorites
                    </button>
                  </div>
                  <ul className="favorites-list">
                    {favorites.map((favorite) => (
                      <li key={favorite.id}>
                        <span>{favorite.name}</span>
                        <button
                          type="button"
                          className="button-text"
                          aria-label={`Remove ${favorite.name} from favorites`}
                          onClick={() => toggleFavorite(favorite)}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <label className="dietary-filter">
                Food preference
                <select
                  value={dietaryFilter}
                  onChange={(event) => handleDietaryFilterChange(event.currentTarget.value)}
                >
                  <option value="all">All food ideas</option>
                  {Object.entries(DIETARY_OPTION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="dietary-note">
                Dietary tags describe possible food adaptations, not guaranteed menu options or
                allergy safety. Confirm ingredients and preparation with the restaurant.
              </p>
              <form className="where-form" onSubmit={handleCitySubmit}>
                <fieldset className="source-choice">
                  <legend className="city-label">Restaurant results from</legend>
                  <label className="inline-radio">
                    <input
                      type="radio"
                      name="restaurant-source"
                      checked={restaurantSource === "google"}
                      onChange={() => setRestaurantSource("google")}
                    />
                    Google Maps search
                  </label>
                  <label className="inline-radio">
                    <input
                      type="radio"
                      name="restaurant-source"
                      checked={restaurantSource === "demo"}
                      onChange={() => setRestaurantSource("demo")}
                    />
                    {DEMO_AREA.name} demo list
                  </label>
                </fieldset>

                <div className="city-field">
                  <label htmlFor="restaurant-city" className="city-label">
                    City for restaurant ideas
                  </label>
                  <div className="city-row">
                    <input
                      id="restaurant-city"
                      className="text-input"
                      type="text"
                      value={city}
                      onChange={(event) => {
                        setCity(event.target.value);
                        setSearchNearMe(false);
                      }}
                      autoComplete="address-level2"
                      maxLength={100}
                      aria-describedby="restaurant-city-hint"
                    />
                    {restaurantSource === "google" && (
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => void handleUseMyLocation()}
                        disabled={locating}
                      >
                        {locating ? "Finding you…" : "Use my location"}
                      </button>
                    )}
                  </div>
                  <p id="restaurant-city-hint" className="city-hint">
                    {restaurantSource === "google"
                      ? "Searches Google Maps for the selected food in this city. “Use my location” asks your browser once and isn't saved."
                      : `Uses a small, hand-checked demo list for ${DEMO_AREA.name} (Champaign or Urbana). It isn't a live nearby search.`}
                  </p>
                  {nearMeActive && (
                    <p className="near-me-note">
                      Searching near <strong>your current location</strong>.{" "}
                      <button
                        type="button"
                        className="button-text"
                        onClick={() => setSearchNearMe(false)}
                      >
                        Use the city instead
                      </button>
                    </p>
                  )}
                  {locationError && restaurantSource === "google" && (
                    <p className="field-error" role="alert">
                      {locationError}
                    </p>
                  )}
                </div>
              </form>

              <RecommendationList
                items={visibleRecommendations}
                favoriteIds={favoriteIds}
                onToggleFavorite={toggleFavorite}
                activeId={
                  restaurantState.status === "idle"
                    ? undefined
                    : restaurantState.target.recommendation.id
                }
                restaurantPanelId={RESTAURANT_PANEL_ID}
                onFindRestaurants={(item) => findRestaurants(item)}
              />
              {visibleRecommendations.length === 0 && (
                <p className="dietary-empty" role="status">
                  No food ideas match this preference. Choose another filter to see all available
                  ideas.
                </p>
              )}

              {restaurantState.status !== "idle" && (
                <RestaurantPanel
                  id={RESTAURANT_PANEL_ID}
                  ref={restaurantPanelRef}
                  state={restaurantState}
                  currentWhere={currentWhere()}
                  onRetry={() =>
                    findRestaurants(
                      restaurantState.target.recommendation,
                      restaurantState.target.where,
                    )
                  }
                  onUseDemoArea={() => switchToDemoArea(restaurantState.target.recommendation)}
                />
              )}
            </>
          )}

          {selectionDiffers && selectedMood && (
            <p className="selection-note">
              You&apos;ve selected <strong>{moodLabel(selectedMood)}</strong>. Select “Get
              recommendations” to update.
            </p>
          )}

          {request.status === "success" && (
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={chooseDifferentMood}
              >
                Choose a different mood
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="site-footer">
        <p>
          Mood-to-food pairings, the food vibe quiz, and the playlist questions are curated, playful
          design choices, not scientific findings or medical, nutritional, or psychological advice.
          Restaurant results come from Google Maps when it&apos;s set up, or from a labeled{" "}
          {DEMO_AREA.name} demo list that may be out of date.
        </p>
      </footer>
    </div>
  );
}
