import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MOODS, type Mood, type RecommendationResponse } from "../../shared/moods";
import { renderApp } from "./renderApp";

const FAKE_CUISINES = ["ramen", "pho", "sichuan"] as const;

// Frontend tests mock HTTP. The real engine is covered by the server tests.
function fakeResult(mood: Mood): RecommendationResponse {
  return {
    mood,
    source: "manual",
    recommendations: [1, 2, 3].map((n) => ({
      id: `${mood}-food-${n}`,
      name: `${mood} food ${n}`,
      explanation: `Reason ${n} this fits a ${mood} mood.`,
      cuisine: FAKE_CUISINES[n - 1]!,
      dietaryOptions: n === 1 ? ["vegetarian", "vegan"] : undefined,
    })),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function requestedMood(init: RequestInit | undefined): Mood {
  return (JSON.parse(String(init?.body)) as { mood: Mood }).mood;
}

/** A fetch mock that answers every request with the fake result for its mood. */
function mockSuccessfulFetch() {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
    jsonResponse(fakeResult(requestedMood(init))),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Lets a test decide exactly when each pending request resolves. */
function mockDeferredFetch() {
  const pending: { mood: Mood; resolve: (response: Response) => void }[] = [];
  const fetchMock = vi.fn(
    (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
        pending.push({ mood: requestedMood(init), resolve });
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, pending };
}

function getButton() {
  return screen.getByRole("button", { name: /get recommendations|finding food/i });
}

function resultCards() {
  return within(screen.getByRole("list", { name: "Food recommendations" })).getAllByRole(
    "listitem",
  );
}

describe("App", () => {
  it("shows the home page and separate starting points", () => {
    renderApp("/");

    expect(screen.getByRole("banner")).toHaveTextContent("TasteSync");
    expect(screen.getByRole("heading", { name: "How do you want to start?" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /pick your mood/i })).toHaveAttribute("href", "/mood");
    expect(screen.getByRole("link", { name: /find your food vibe/i })).toHaveAttribute(
      "href",
      "/quiz",
    );
    expect(screen.getByRole("link", { name: /bring your spotify playlist/i })).toHaveAttribute(
      "href",
      "/playlist",
    );
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("shows all five moods on their own page", () => {
    renderApp("/mood");

    expect(screen.getByRole("heading", { name: "Pick your mood" })).toBeInTheDocument();
    for (const label of ["Upbeat", "Calm", "Stressed", "Low-energy", "Adventurous"]) {
      expect(screen.getByRole("radio", { name: label })).not.toBeChecked();
    }
    expect(screen.getAllByRole("radio")).toHaveLength(MOODS.length);
  });

  it("asks for a mood instead of calling the API when none is selected", async () => {
    const fetchMock = mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(getButton());

    expect(screen.getByRole("alert")).toHaveTextContent(/choose a mood first/i);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Upbeat" })).toHaveFocus();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("calls the backend and shows three recommendations for the selected mood", async () => {
    const fetchMock = mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Stressed" }));
    await user.click(getButton());

    expect(await screen.findByRole("heading", { name: /feeling stressed/i })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/recommendations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ mood: "stressed", source: "manual" }),
      }),
    );

    const cards = resultCards();
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent("stressed food 1");
    expect(cards[0]).toHaveTextContent("Reason 1 this fits a stressed mood.");
    expect(screen.getByText("Mood chosen manually")).toBeInTheDocument();
  });

  it("saves and restores favorite recommendations", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    const firstRender = renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Save calm food 1 as favorites" }));
    await user.click(screen.getByRole("link", { name: "Saved ideas" }));

    expect(screen.getByRole("region", { name: "Saved favorites" })).toHaveTextContent(
      "calm food 1",
    );
    expect(localStorage.getItem("tastesync:favorites")).toContain("calm-food-1");

    firstRender.unmount();
    renderApp();
    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("link", { name: "Saved ideas" }));
    expect(screen.getByRole("region", { name: "Saved favorites" })).toHaveTextContent(
      "calm food 1",
    );

    await user.click(
      within(screen.getByRole("region", { name: "Saved favorites" })).getByRole("button", {
        name: "Remove calm food 1 from favorites",
      }),
    );
    expect(screen.queryByRole("region", { name: "Saved favorites" })).not.toBeInTheDocument();
  });

  it("clears all saved favorites at once", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Save calm food 1 as favorites" }));
    await user.click(screen.getByRole("button", { name: "Save calm food 2 as favorites" }));
    await user.click(screen.getByRole("link", { name: "Saved ideas" }));
    expect(screen.getByRole("region", { name: "Saved favorites" })).toHaveTextContent(
      "calm food 1",
    );
    expect(screen.getByRole("region", { name: "Saved favorites" })).toHaveTextContent(
      "calm food 2",
    );

    await user.click(screen.getByRole("button", { name: "Clear all favorites" }));

    expect(screen.queryByRole("region", { name: "Saved favorites" })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("tastesync:favorites") ?? "null")).toEqual([]);
  });

  it("keeps recent recommendations across reloads and can clear the history", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    const firstRender = renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    expect(localStorage.getItem("tastesync:recommendation-history")).toContain("calm-food-1");

    firstRender.unmount();
    renderApp();
    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling upbeat/i });
    await user.click(screen.getByRole("link", { name: "Saved ideas" }));

    expect(screen.getByRole("list", { name: "Recent recommendations" })).toHaveTextContent(
      /Calm: calm food 1, calm food 2, calm food 3/,
    );

    await user.click(screen.getByRole("button", { name: "Clear history" }));
    expect(screen.queryByRole("list", { name: "Recent recommendations" })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("tastesync:recommendation-history") ?? "null")).toEqual(
      [],
    );
  });

  it("hides a food idea in this browser and can show it again", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    const firstRender = renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Hide calm food 1" }));

    expect(resultCards()).toHaveLength(2);
    expect(screen.queryByRole("heading", { name: "calm food 1" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(localStorage.getItem("tastesync:skipped-foods")).toContain("calm-food-1"),
    );

    firstRender.unmount();
    renderApp();
    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    expect(resultCards()).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Show hidden ideas (1)" }));
    expect(resultCards()).toHaveLength(3);
    expect(resultCards()[0]).toHaveTextContent("calm food 1");
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("tastesync:skipped-foods") ?? "null")).toEqual([]),
    );
  });

  it("explains when every matching idea is hidden", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Hide calm food 1" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Food preference" }), "vegan");

    expect(screen.getByText(/every matching idea is hidden/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pick one for me" })).toBeDisabled();
    expect(screen.queryByText(/no food ideas match this preference/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show hidden ideas (1)" }));
    expect(resultCards()).toHaveLength(1);
    expect(resultCards()[0]).toHaveTextContent("calm food 1");
  });

  it("picks one visible idea at random, then a different one", async () => {
    mockSuccessfulFetch();
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Pick one for me" }));

    expect(screen.getByText(/tastesync picked/i)).toHaveTextContent("calm food 1");
    expect(resultCards()[0]).toHaveAttribute("data-picked", "true");
    expect(resultCards()[0]).toHaveTextContent("Picked for you");
    expect(screen.getByText(/chooses at random from the ideas still showing/i)).toBeInTheDocument();

    random.mockReturnValue(0);
    await user.click(screen.getByRole("button", { name: "Pick again" }));
    expect(screen.getByText(/tastesync picked/i)).toHaveTextContent("calm food 2");
    expect(resultCards()[1]).toHaveAttribute("data-picked", "true");
    expect(resultCards()[0]).not.toHaveAttribute("data-picked");
  });

  it("copies an idea and reports when the clipboard is blocked", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.click(screen.getByRole("button", { name: "Copy calm food 2 to share" }));

    expect(await screen.findByText(/copied “calm food 2” to the clipboard/i)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(
      "TasteSync idea for a calm mood: calm food 2. Reason 2 this fits a calm mood.",
    );

    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    await user.click(screen.getByRole("button", { name: "Copy calm food 1 to share" }));
    expect(await screen.findByText(/couldn't copy “calm food 1”/i)).toBeInTheDocument();
  });

  it("filters food ideas by available dietary options", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling calm/i });
    await user.selectOptions(screen.getByRole("combobox", { name: "Food preference" }), "vegan");

    const cards = resultCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent("calm food 1");
    expect(cards[0]).toHaveTextContent("Vegan options");
    expect(screen.getByText(/not guaranteed menu options or allergy safety/i)).toBeInTheDocument();
  });

  it("supports choosing a mood with the keyboard", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp("/");

    await user.tab();
    expect(screen.getByRole("link", { name: "TasteSync home" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Start" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Mood" })).toHaveFocus();
    await user.keyboard("[Enter]");
    await user.tab();
    expect(screen.getByRole("radio", { name: "Upbeat" })).toHaveFocus();
    await user.keyboard("[Space]");
    await user.keyboard("[ArrowDown]");
    expect(screen.getByRole("radio", { name: "Calm" })).toBeChecked();
    await user.tab();
    expect(getButton()).toHaveFocus();
    await user.keyboard("[Enter]");

    expect(await screen.findByRole("heading", { name: /feeling calm/i })).toBeInTheDocument();
  });

  it("updates results after changing the mood", async () => {
    mockSuccessfulFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());
    await screen.findByRole("heading", { name: /feeling upbeat/i });

    await user.click(screen.getByRole("button", { name: /choose a different mood/i }));
    expect(screen.getByRole("radio", { name: "Upbeat" })).toHaveFocus();

    await user.click(screen.getByRole("radio", { name: "Adventurous" }));
    await user.click(getButton());
    expect(
      await screen.findByRole("heading", { name: /feeling adventurous/i }),
    ).toBeInTheDocument();
    expect(resultCards()[0]).toHaveTextContent("adventurous food 1");
  });

  it("shows a loading state while the request is in flight", async () => {
    const { pending } = mockDeferredFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Low-energy" }));
    await user.click(getButton());

    expect(screen.getByText(/finding ideas for when you're feeling low-energy/i)).toBeVisible();
    expect(screen.getByRole("region", { name: "Your recommendations" })).toHaveAttribute(
      "aria-busy",
      "true",
    );

    pending[0]!.resolve(jsonResponse(fakeResult("low-energy")));
    expect(await screen.findByRole("heading", { name: /feeling low-energy/i })).toBeInTheDocument();
  });

  it("never labels results with the wrong mood when requests overlap", async () => {
    const { pending } = mockDeferredFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());
    await user.click(screen.getByRole("link", { name: "Mood" }));
    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());

    expect(pending.map((p) => p.mood)).toEqual(["upbeat", "calm"]);
    // The older request answers late; it must be ignored.
    pending[1]!.resolve(jsonResponse(fakeResult("calm")));
    pending[0]!.resolve(jsonResponse(fakeResult("upbeat")));

    expect(await screen.findByRole("heading", { name: /feeling calm/i })).toBeInTheDocument();
    await waitFor(() => expect(resultCards()[0]).toHaveTextContent("calm food 1"));
    expect(screen.queryByText(/upbeat food/i)).not.toBeInTheDocument();
  });

  it("shows the in-flight mood, not the newly selected one, while loading", async () => {
    const { pending } = mockDeferredFetch();
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());
    await user.click(screen.getByRole("link", { name: "Mood" }));
    await user.click(screen.getByRole("radio", { name: "Stressed" }));

    expect(screen.getByRole("radio", { name: "Stressed" })).toBeChecked();
    await user.click(screen.getByRole("link", { name: "Recommendations" }));
    expect(screen.getByText(/feeling upbeat…/i)).toBeInTheDocument();

    pending[0]!.resolve(jsonResponse(fakeResult("upbeat")));
    expect(await screen.findByRole("heading", { name: /feeling upbeat/i })).toBeInTheDocument();
  });

  it("shows a server error and recovers with Try again", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: "INTERNAL_ERROR", message: "Something broke" } }, 500),
      )
      .mockResolvedValueOnce(jsonResponse(fakeResult("calm")));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Calm" }));
    await user.click(getButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't load recommendations for “calm”/i);
    expect(alert).toHaveTextContent("Something broke");

    await user.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: /feeling calm/i })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains when the backend cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't reach the tastesync server/i,
    );
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("rejects a response for a different mood than requested", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(fakeResult("calm"))));
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("radio", { name: "Upbeat" }));
    await user.click(getButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(/unexpected response/i);
    expect(screen.queryByRole("heading", { name: /feeling calm/i })).not.toBeInTheDocument();
  });
});
