import { useEffect, useRef, useState, type FormEvent } from "react";
import { BrowserRouter, Link, useLocation, useNavigate } from "react-router-dom";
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
import { DecisionTools } from "./components/DecisionTools";
import { FoodVibeQuiz } from "./components/FoodVibeQuiz";
import { MoodPicker } from "./components/MoodPicker";
import { PlaylistVibe } from "./components/PlaylistVibe";
import { RecommendationList } from "./components/RecommendationList";
import { RestaurantPanel } from "./components/RestaurantPanel";
import { SpotifyUnavailableNotice } from "./components/SpotifyUnavailableNotice";
import type { SuggestionConfirmation } from "./components/SuggestionResult";
import { LocationError, getCurrentLocation } from "./geolocation";
import {
  favoriteFromPlace,
  loadFavoriteRestaurants,
  restaurantFavoriteKey,
  saveFavoriteRestaurants,
  type FavoriteRestaurant,
} from "./restaurantFavoritesStorage";
import { loadSelectedMood, saveSelectedMood } from "./moodStorage";
import { pickOne, shareIdeaText } from "./pickRecommendation";
import { loadSkippedFoodIds, saveSkippedFoodIds } from "./skippedFoods";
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

type RestaurantSource = "google" | "demo";
type Page = "home" | "mood" | "quiz" | "playlist" | "recommendations" | "saved" | "not-found";

const VALIDATION_ERROR_ID = "mood-error";
const RESTAURANT_PANEL_ID = "restaurant-panel";

function focusMoodPicker(fieldset: HTMLFieldSetElement | null) {
  const radio =
    fieldset?.querySelector<HTMLInputElement>("input[type=radio]:checked") ??
    fieldset?.querySelector<HTMLInputElement>("input[type=radio]");
  radio?.focus();
  fieldset?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function pageFor(pathname: string): Page {
  switch (pathname) {
    case "/":
      return "home";
    case "/mood":
      return "mood";
    case "/quiz":
      return "quiz";
    case "/playlist":
      return "playlist";
    case "/recommendations":
      return "recommendations";
    case "/saved":
      return "saved";
    default:
      return "not-found";
  }
}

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
  return (
    <BrowserRouter>
      <TasteSyncApp />
    </BrowserRouter>
  );
}

function TasteSyncApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const page = pageFor(location.pathname);
  // Restore only the last manual selection; recommendations are fetched when the user asks.
  const [selectedMood, setSelectedMood] = useState<Mood | null>(loadSelectedMood);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });
  const [showValidation, setShowValidation] = useState(false);
  const [favoriteRestaurants, setFavoriteRestaurants] =
    useState<FavoriteRestaurant[]>(loadFavoriteRestaurants);
  const [history, setHistory] = useState<RecommendationResponse[]>(loadRecommendationHistory);
  const [dietaryFilter, setDietaryFilter] = useState<DietaryOption | "all">("all");
  const [skippedIds, setSkippedIds] = useState<string[]>(loadSkippedFoodIds);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  const [restaurantSource, setRestaurantSource] = useState<RestaurantSource>("google");
  const [city, setCity] = useState(DEFAULT_CITY_INPUT);
  // The browser position is kept in memory only, and only after "Use my location".
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [searchNearMe, setSearchNearMe] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const restaurants = useRestaurantSearch();
  const favoriteRestaurantKeys = new Set(
    favoriteRestaurants.map((favorite) =>
      favorite.source === "demo"
        ? restaurantFavoriteKey("demo", favorite.restaurant.id)
        : restaurantFavoriteKey("google", favorite.id),
    ),
  );
  const matchingRecommendations =
    request.status === "success"
      ? request.result.recommendations.filter(
          (item) => dietaryFilter === "all" || item.dietaryOptions?.includes(dietaryFilter),
        )
      : [];
  const skippedIdSet = new Set(skippedIds);
  const visibleRecommendations = matchingRecommendations.filter(
    (item) => !skippedIdSet.has(item.id),
  );
  const hiddenCount = matchingRecommendations.length - visibleRecommendations.length;
  const pickedItem = visibleRecommendations.find((item) => item.id === pickedId) ?? null;

  const controllerRef = useRef<AbortController | null>(null);
  const pickerRef = useRef<HTMLFieldSetElement>(null);
  const restaurantPanelRef = useRef<HTMLElement>(null);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousPathRef = useRef(location.pathname);
  const focusPickerAfterNavigationRef = useRef(false);

  // Cancel any in-flight request if the app unmounts.
  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(() => saveRecommendationHistory(history), [history]);
  useEffect(() => saveSkippedFoodIds(skippedIds), [skippedIds]);
  useEffect(() => {
    if (previousPathRef.current !== location.pathname) {
      previousPathRef.current = location.pathname;
      if (focusPickerAfterNavigationRef.current) {
        focusPickerAfterNavigationRef.current = false;
        focusMoodPicker(pickerRef.current);
      } else {
        pageHeadingRef.current?.focus();
      }
    }
  }, [location.pathname]);

  async function loadRecommendations(choice: MoodChoice) {
    // Only the latest request may update the screen; cancel older ones.
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    // Restaurant results belong to the old recommendations.
    restaurants.reset();

    setPickedId(null);
    setCopyNotice(null);
    setRequest({ status: "loading", choice });
    navigate("/recommendations");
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

  function toggleFavoriteRestaurant(restaurant: FavoriteRestaurant) {
    const key =
      restaurant.source === "demo"
        ? restaurantFavoriteKey("demo", restaurant.restaurant.id)
        : restaurantFavoriteKey("google", restaurant.id);
    const next = favoriteRestaurantKeys.has(key)
      ? favoriteRestaurants.filter((favorite) => {
          const favoriteKey =
            favorite.source === "demo"
              ? restaurantFavoriteKey("demo", favorite.restaurant.id)
              : restaurantFavoriteKey("google", favorite.id);
          return favoriteKey !== key;
        })
      : [...favoriteRestaurants, restaurant];
    setFavoriteRestaurants(next);
    saveFavoriteRestaurants(next);
  }

  function clearFavoriteRestaurants() {
    setFavoriteRestaurants([]);
    saveFavoriteRestaurants([]);
  }

  function clearRecommendationHistory() {
    setHistory([]);
  }

  function skipRecommendation(item: FoodRecommendation) {
    setSkippedIds((current) => (current.includes(item.id) ? current : [...current, item.id]));
    if (pickedId === item.id) setPickedId(null);
    const activeSearch = restaurants.state;
    if (activeSearch.status !== "idle" && activeSearch.target.recommendation.id === item.id) {
      restaurants.reset();
    }
  }

  function showHiddenIdeas() {
    if (request.status !== "success") return;
    const matching = new Set(matchingRecommendations.map((item) => item.id));
    setSkippedIds((current) => current.filter((id) => !matching.has(id)));
  }

  function handlePickOne() {
    const alternatives = visibleRecommendations.filter((item) => item.id !== pickedId);
    const pool = alternatives.length > 0 ? alternatives : visibleRecommendations;
    const choice = pickOne(pool);
    if (!choice) return;
    setPickedId(choice.id);
    setCopyNotice(null);
  }

  async function copyIdea(item: FoodRecommendation) {
    if (request.status !== "success") return;
    const text = shareIdeaText(moodLabel(request.result.mood), item);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard is not available");
      }
      await navigator.clipboard.writeText(text);
      setCopyNotice(`Copied “${item.name}” to the clipboard.`);
    } catch {
      setCopyNotice(`Couldn't copy “${item.name}”. Clipboard access was blocked.`);
    }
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMood) {
      setShowValidation(true);
      focusMoodPicker(pickerRef.current);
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
    focusPickerAfterNavigationRef.current = true;
    navigate("/mood");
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
  const isLoading = request.status === "loading";
  const isLoadingSelected =
    isLoading && request.choice.suggestion === undefined && request.choice.mood === selectedMood;
  const loadingFlow = isLoading ? request.choice.suggestion?.from : undefined;
  const nearMeActive = restaurantSource === "google" && searchNearMe && position !== null;

  return (
    <div className="page">
      <header className="site-header">
        <div className="site-navigation">
          <Link className="brand" to="/" aria-label="TasteSync home">
            Taste<span className="brand-accent">Sync</span>
          </Link>
          <nav className="primary-navigation" aria-label="Main navigation">
            <Link to="/" aria-current={page === "home" ? "page" : undefined}>
              Start
            </Link>
            <Link to="/mood" aria-current={page === "mood" ? "page" : undefined}>
              Mood
            </Link>
            <Link to="/quiz" aria-current={page === "quiz" ? "page" : undefined}>
              Quiz
            </Link>
            <Link to="/playlist" aria-current={page === "playlist" ? "page" : undefined}>
              Playlist
            </Link>
            {request.status !== "idle" && (
              <Link
                to="/recommendations"
                aria-current={page === "recommendations" ? "page" : undefined}
              >
                Recommendations
              </Link>
            )}
            <Link to="/saved" aria-current={page === "saved" ? "page" : undefined}>
              Saved ideas
            </Link>
          </nav>
        </div>
        <h1 className="headline">Not sure what to eat? Start with how you feel.</h1>
        <p className="intro">
          Pick your mood, take a quick music quiz, or describe a Spotify playlist to find your food
          vibe. TasteSync suggests three kinds of food that fit, with a quick reason for each.
          They&apos;re curated ideas to help you decide faster, not nutrition advice.
        </p>
      </header>

      <main className="content">
        <section
          className="panel page-screen"
          aria-labelledby="start-title"
          hidden={page !== "home"}
        >
          <h2
            id="start-title"
            className="section-title"
            ref={page === "home" ? pageHeadingRef : undefined}
            tabIndex={page === "home" ? -1 : undefined}
          >
            How do you want to start?
          </h2>
          <div className="start-choices">
            <Link className="start-choice" to="/mood">
              <span className="start-choice-title">Pick your mood</span>
              <span className="start-choice-text">Choose one of five moods yourself.</span>
            </Link>
            <Link className="start-choice" to="/quiz">
              <span className="start-choice-title">Find your food vibe</span>
              <span className="start-choice-text">
                Answer five quick music questions and we&apos;ll suggest one.
              </span>
            </Link>
            <Link className="start-choice" to="/playlist">
              <span className="start-choice-title">Bring your Spotify playlist</span>
              <span className="start-choice-text">
                Share a playlist link and describe it in three quick questions.
              </span>
            </Link>
          </div>
        </section>

        <section
          className="panel page-screen"
          aria-labelledby="mood-title"
          hidden={page !== "mood"}
        >
          <h2
            id="mood-title"
            className="section-title"
            ref={page === "mood" ? pageHeadingRef : undefined}
            tabIndex={page === "mood" ? -1 : undefined}
          >
            Pick your mood
          </h2>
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
              <button type="submit" className="button button-primary" disabled={isLoadingSelected}>
                {isLoadingSelected ? "Finding food…" : "Get recommendations"}
              </button>
              <Link className="button-text" to="/">
                Back to start
              </Link>
            </div>
          </form>
        </section>

        <section
          className="panel page-screen"
          aria-labelledby="quiz-title"
          hidden={page !== "quiz"}
        >
          <h2
            id="quiz-title"
            className="section-title"
            ref={page === "quiz" ? pageHeadingRef : undefined}
            tabIndex={page === "quiz" ? -1 : undefined}
          >
            Find your food vibe
          </h2>
          <FoodVibeQuiz
            onConfirm={(confirmation) => handleSuggestionConfirm("quiz", confirmation)}
            isLoading={loadingFlow === "quiz"}
          />
          <Link className="button-text" to="/">
            Back to start
          </Link>
        </section>

        <section
          className="panel page-screen"
          aria-labelledby="playlist-title"
          hidden={page !== "playlist"}
        >
          <h2
            id="playlist-title"
            className="section-title"
            ref={page === "playlist" ? pageHeadingRef : undefined}
            tabIndex={page === "playlist" ? -1 : undefined}
          >
            Bring your Spotify playlist
          </h2>
          <PlaylistVibe
            onConfirm={(confirmation) => handleSuggestionConfirm("playlist", confirmation)}
            isLoading={loadingFlow === "playlist"}
            isActive={page === "playlist"}
          />
          <SpotifyUnavailableNotice />
          <Link className="button-text" to="/">
            Back to start
          </Link>
        </section>

        <section
          className="panel results page-screen"
          aria-labelledby="results-title"
          aria-busy={isLoading}
          hidden={page !== "recommendations"}
        >
          <h2
            id="results-title"
            className="section-title"
            ref={page === "recommendations" ? pageHeadingRef : undefined}
            tabIndex={page === "recommendations" ? -1 : undefined}
          >
            {request.status === "success"
              ? `Ideas for when you're feeling ${moodLabel(request.result.mood).toLowerCase()}`
              : "Your recommendations"}
          </h2>

          <div role="status" className="status-region">
            {request.status === "idle" && (
              <p className="placeholder">
                You don&apos;t have recommendations yet. Choose a starting point to get food ideas.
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

          {request.status === "idle" && (
            <div className="actions">
              <Link className="button button-primary" to="/">
                Choose how to start
              </Link>
            </div>
          )}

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

              <DecisionTools
                canPick={visibleRecommendations.length > 0}
                hasPick={pickedItem !== null}
                hiddenCount={hiddenCount}
                pickedName={pickedItem?.name ?? null}
                copyNotice={copyNotice}
                onPick={handlePickOne}
                onShowHidden={showHiddenIdeas}
              />
              <RecommendationList
                items={visibleRecommendations}
                pickedId={pickedItem?.id}
                onSkip={skipRecommendation}
                onCopy={(item) => void copyIdea(item)}
                activeId={
                  restaurantState.status === "idle"
                    ? undefined
                    : restaurantState.target.recommendation.id
                }
                restaurantPanelId={RESTAURANT_PANEL_ID}
                onFindRestaurants={(item) => findRestaurants(item)}
              />
              {visibleRecommendations.length === 0 && hiddenCount === 0 && (
                <p className="dietary-empty" role="status">
                  No food ideas match this preference. Choose another filter to see all available
                  ideas.
                </p>
              )}
              {visibleRecommendations.length === 0 && hiddenCount > 0 && (
                <p className="dietary-empty" role="status">
                  Every matching idea is hidden. Show hidden ideas to see them again.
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
                  favoriteRestaurantKeys={favoriteRestaurantKeys}
                  onToggleDemoFavorite={(restaurant) =>
                    toggleFavoriteRestaurant({ source: "demo", restaurant })
                  }
                  onToggleGoogleFavorite={(place) =>
                    toggleFavoriteRestaurant(favoriteFromPlace(place))
                  }
                />
              )}
              <div className="actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={chooseDifferentMood}
                >
                  Choose a different mood
                </button>
                <Link className="button-text" to="/saved">
                  View saved ideas
                </Link>
              </div>
            </>
          )}
        </section>

        <section
          className="panel page-screen"
          aria-labelledby="saved-title"
          hidden={page !== "saved"}
        >
          <h2
            id="saved-title"
            className="section-title"
            ref={page === "saved" ? pageHeadingRef : undefined}
            tabIndex={page === "saved" ? -1 : undefined}
          >
            Saved ideas
          </h2>
          <section className="favorites-section" aria-label="Saved restaurants">
            <div className="favorites-header">
              <h3>Saved restaurants</h3>
              {favoriteRestaurants.length > 0 && (
                <button
                  type="button"
                  className="button-text"
                  onClick={clearFavoriteRestaurants}
                >
                  Clear saved restaurants
                </button>
              )}
            </div>
            {favoriteRestaurants.length > 0 ? (
              <ul className="favorites-list">
                {favoriteRestaurants.map((favorite) =>
                  favorite.source === "demo" ? (
                    <li key={restaurantFavoriteKey("demo", favorite.restaurant.id)}>
                      <span>
                        <strong>{favorite.restaurant.name}</strong>
                        <br />
                        {favorite.restaurant.address}
                      </span>
                      <button
                        type="button"
                        className="button-text"
                        aria-label={`Remove ${favorite.restaurant.name} from saved restaurants`}
                        onClick={() => toggleFavoriteRestaurant(favorite)}
                      >
                        Remove
                      </button>
                    </li>
                  ) : (
                    <li key={restaurantFavoriteKey("google", favorite.id)}>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=restaurant&query_place_id=${encodeURIComponent(
                          favorite.id,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open saved place in Google Maps
                        <span className="visually-hidden"> (opens in a new tab)</span>
                      </a>
                      <button
                        type="button"
                        className="button-text"
                        aria-label="Remove saved Google Maps restaurant"
                        onClick={() => toggleFavoriteRestaurant(favorite)}
                      >
                        Remove
                      </button>
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <p className="placeholder">You haven&apos;t saved any restaurants yet.</p>
            )}
          </section>

          {history.length > 0 ? (
            <section className="history-section" aria-labelledby="history-title">
              <div className="favorites-header">
                <h3 id="history-title">Recent recommendations ({history.length})</h3>
                <button type="button" className="button-text" onClick={clearRecommendationHistory}>
                  Clear history
                </button>
              </div>
              <ol className="history-list" aria-label="Recent recommendations">
                {history.map((entry, index) => (
                  <li key={`${entry.mood}-${index}`}>
                    <strong>{moodLabel(entry.mood)}:</strong>{" "}
                    {entry.recommendations.map((item) => item.name).join(", ")}
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <p className="placeholder">Your recent recommendations will show up here.</p>
          )}
          <div className="actions">
            <Link className="button button-primary" to="/">
              Find food ideas
            </Link>
          </div>
        </section>

        {page === "not-found" && (
          <section className="panel" aria-labelledby="not-found-title">
            <h2 id="not-found-title" className="section-title">
              Page not found
            </h2>
            <Link className="button button-primary" to="/">
              Go to TasteSync
            </Link>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <p>
          Food pairings, quiz results, and playlist questions are playful suggestions—not scientific
          or health advice. Restaurant results use Google Maps when available, or a potentially
          outdated {DEMO_AREA.name} demo list.
        </p>
      </footer>
    </div>
  );
}
