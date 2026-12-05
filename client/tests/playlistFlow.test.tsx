import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Mood, MoodSource, RecommendationResponse } from "../../shared/moods";
import { App } from "../src/App";
import { SELECTED_MOOD_STORAGE_KEY } from "../src/moodStorage";

const ID = "37i9dQZF1DXcBWIGoYBM5M";
const SHARE_LINK = `https://open.spotify.com/playlist/${ID}?si=abc123`;

function recommendationsFor(mood: Mood, source: MoodSource): RecommendationResponse {
  return {
    mood,
    source,
    recommendations: [1, 2, 3].map((n) => ({
      id: `${mood}-${n}`,
      name: `${mood} food ${n}`,
      explanation: `Reason ${n}.`,
      cuisine: "ramen",
    })),
  };
}

function mockRecommendations() {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { mood: Mood; source: MoodSource };
    return Response.json(recommendationsFor(body.mood, body.source));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function openPlaylist() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: /bring your spotify playlist/i }));
  return user;
}

async function describePlaylist(
  user: ReturnType<typeof userEvent.setup>,
  labels: [string, string, string],
) {
  for (const label of labels) await user.click(screen.getByRole("radio", { name: label }));
  await user.click(screen.getByRole("button", { name: "See my food vibe" }));
}

function linkField() {
  return screen.getByRole("textbox", { name: /spotify playlist link/i });
}

describe("bring your Spotify playlist", () => {
  it("is offered alongside the manual and quiz choices", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = userEvent.setup();
    render(<App />);
    const choice = screen.getByRole("button", { name: /bring your spotify playlist/i });
    expect(choice).toHaveAttribute("aria-pressed", "false");

    await user.click(choice);

    expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Describe your playlist" })).toBeInTheDocument();
    expect(
      screen.getAllByText("Food matches are based on how you describe your playlist.").length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("radio", { name: "Upbeat" })).not.toBeInTheDocument();
  });

  it("shows Spotify's embed built only from the playlist ID, with an availability caveat", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();

    await user.type(linkField(), SHARE_LINK);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));

    const player = screen.getByTitle("Spotify player for your playlist");
    expect(player.tagName).toBe("IFRAME");
    expect(player).toHaveAttribute("src", `https://open.spotify.com/embed/playlist/${ID}`);
    expect(player).toHaveAttribute("allow", expect.stringContaining("encrypted-media"));
    expect(screen.getByText(/may be private, deleted, or blocked/i)).toBeInTheDocument();
    expect(screen.getByText(/TasteSync can't check it/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open on spotify/i })).toHaveAttribute(
      "href",
      `https://open.spotify.com/playlist/${ID}`,
    );
  });

  it("rejects links that aren't Spotify playlists and never renders them", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();

    await user.type(linkField(), `https://evil.example/playlist/${ID}`);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /only playlist links from open.spotify.com/i,
    );
    expect(linkField()).toHaveAttribute("aria-invalid", "true");
    expect(linkField()).toHaveFocus();
    expect(screen.queryByTitle("Spotify player for your playlist")).not.toBeInTheDocument();

    await user.clear(linkField());
    await user.type(linkField(), `https://open.spotify.com/track/${ID}`);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/isn't a playlist/i);
  });

  it("replaces a shown playlist with nothing when a later link is invalid, and can remove it", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();
    await user.type(linkField(), SHARE_LINK);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    expect(screen.getByTitle("Spotify player for your playlist")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove playlist" }));
    expect(screen.queryByTitle("Spotify player for your playlist")).not.toBeInTheDocument();
    expect(linkField()).toHaveValue("");
    expect(linkField()).toHaveFocus();

    await user.type(linkField(), SHARE_LINK);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    await user.clear(linkField());
    await user.type(linkField(), "not a link");
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    expect(screen.queryByTitle("Spotify player for your playlist")).not.toBeInTheDocument();
  });

  it("requires all three answers before suggesting a vibe", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();

    await user.click(screen.getByRole("radio", { name: "Relaxed" }));
    await user.click(screen.getByRole("button", { name: "See my food vibe" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Answer all three questions to continue.");
    expect(screen.getByRole("group", { name: /familiarity/i })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("group", { name: /energy/i })).not.toHaveAttribute("aria-invalid");
  });

  it("suggests a vibe from the answers alone and loads recommendations labeled with the playlist source", async () => {
    const fetchMock = mockRecommendations();
    const user = await openPlaylist();
    await user.type(linkField(), SHARE_LINK);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    await describePlaylist(user, ["Relaxed", "A mix", "Refreshing"]);

    const heading = screen.getByRole("heading", { name: "Your playlist's food vibe: Calm" });
    expect(heading).toHaveFocus();
    expect(screen.getByText(/we matched your playlist to/i)).toHaveTextContent(
      "We matched your playlist to Calm because you described it as relaxed, said it's a mix of favorites and new finds, and said it feels refreshing.",
    );
    expect(screen.getByText(/doesn't listen to or analyze it/i)).toHaveTextContent(
      "Food matches are based on how you describe your playlist.",
    );
    // The player stays on screen while the user decides.
    expect(screen.getByTitle("Spotify player for your playlist")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Get Calm food ideas" }));

    expect(await screen.findByRole("heading", { name: /feeling calm/i })).toBeInTheDocument();
    expect(screen.getByText("Mood from how you described your playlist")).toBeInTheDocument();
    // Only the mood and source reach the server: no link, ID, or playlist content.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toEqual({ mood: "calm", source: "playlist" });
    expect(String(init?.body)).not.toContain(ID);
  });

  it("works without a link, for example when the embed won't display", async () => {
    const fetchMock = mockRecommendations();
    const user = await openPlaylist();
    await describePlaylist(user, ["Energetic", "New discoveries", "Adventurous"]);

    expect(
      screen.getByRole("heading", { name: "Your playlist's food vibe: Adventurous" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Get Adventurous food ideas" }));
    expect(
      await screen.findByRole("heading", { name: /feeling adventurous/i }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets the user change the suggestion, which then counts as a manual choice", async () => {
    const fetchMock = mockRecommendations();
    const user = await openPlaylist();
    await describePlaylist(user, ["Relaxed", "Familiar favorites", "Comforting"]);
    expect(
      screen.getByRole("heading", { name: "Your playlist's food vibe: Low-energy" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Choose a different vibe" }));
    const picker = screen.getByRole("group", { name: "Pick a different vibe" });
    await user.click(within(picker).getByRole("radio", { name: "Upbeat" }));
    await user.click(screen.getByRole("button", { name: "Get Upbeat food ideas" }));

    expect(await screen.findByRole("heading", { name: /feeling upbeat/i })).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({
      mood: "upbeat",
      source: "manual",
    });
    expect(
      screen.getByText("Mood chosen manually (playlist answers suggested Low-energy)"),
    ).toBeInTheDocument();
  });

  it("explains a tie and goes back to the answers with them kept", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();
    await describePlaylist(user, ["Relaxed", "A mix", "Comforting"]);

    expect(screen.getByText(/scored the same/i)).toHaveTextContent(
      "Calm and Low-energy scored the same. Your answer to “Which word fits it best?” settled it.",
    );

    await user.click(screen.getByRole("button", { name: "Back to my answers" }));
    expect(screen.getByRole("heading", { name: "Describe your playlist" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Relaxed" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "A mix" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Comforting" })).toBeChecked();
  });

  it("clears answers from the questions or from the result", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();
    expect(screen.queryByRole("button", { name: "Clear answers" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Balanced" }));
    await user.click(screen.getByRole("button", { name: "Clear answers" }));
    expect(screen.getByRole("radio", { name: "Balanced" })).not.toBeChecked();
    expect(screen.getByRole("heading", { name: "Describe your playlist" })).toHaveFocus();

    await describePlaylist(user, ["Balanced", "Familiar favorites", "Comforting"]);
    expect(
      screen.getByRole("heading", { name: "Your playlist's food vibe: Stressed" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear answers" }));
    expect(screen.getByRole("heading", { name: "Describe your playlist" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Balanced" })).not.toBeChecked();
  });

  it("never overwrites the remembered manual mood", async () => {
    window.localStorage.setItem(SELECTED_MOOD_STORAGE_KEY, "stressed");
    mockRecommendations();
    const user = await openPlaylist();
    await describePlaylist(user, ["Energetic", "A mix", "Refreshing"]);
    await user.click(screen.getByRole("button", { name: "Get Upbeat food ideas" }));
    await screen.findByRole("heading", { name: /feeling upbeat/i });

    expect(window.localStorage.getItem(SELECTED_MOOD_STORAGE_KEY)).toBe("stressed");
    await user.click(screen.getByRole("button", { name: /pick your mood/i }));
    expect(screen.getByRole("radio", { name: "Stressed" })).toBeChecked();
  });

  it("keeps the link and answers when switching start modes", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await openPlaylist();
    await user.type(linkField(), SHARE_LINK);
    await user.click(screen.getByRole("button", { name: "Show playlist" }));
    await user.click(screen.getByRole("radio", { name: "Energetic" }));

    await user.click(screen.getByRole("button", { name: /find your food vibe/i }));
    await user.click(screen.getByRole("button", { name: /bring your spotify playlist/i }));

    expect(screen.getByRole("radio", { name: "Energetic" })).toBeChecked();
    expect(screen.getByTitle("Spotify player for your playlist")).toBeInTheDocument();
  });
});
