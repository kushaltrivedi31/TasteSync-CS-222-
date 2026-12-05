import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RecommendationResponse } from "../../shared/moods";
import { App } from "../src/App";
import { SELECTED_MOOD_STORAGE_KEY } from "../src/moodStorage";

const UPBEAT: RecommendationResponse = {
  mood: "upbeat",
  source: "manual",
  recommendations: [1, 2, 3].map((n) => ({
    id: `upbeat-${n}`,
    name: `Food ${n}`,
    explanation: `Reason ${n}.`,
    cuisine: "poke",
  })),
};

async function openPlaylistMode() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: /bring your spotify playlist/i }));
  return user;
}

function note() {
  return screen.getByRole("complementary", { name: "Automatic Spotify mood detection" });
}

describe("automatic Spotify mood detection (unavailable)", () => {
  it("explains that automatic analysis is unavailable and points to the supported playlist flow", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await openPlaylistMode();

    expect(within(note()).getByText("Not available")).toBeInTheDocument();
    expect(note()).toHaveTextContent(/doesn't connect to your spotify account/i);
    expect(note()).toHaveTextContent(/guess your mood from music/i);
    expect(note()).toHaveTextContent(/share a playlist to play it here and describe it yourself/i);
    const link = within(note()).getByRole("link", { name: /spotify developer policy/i });
    expect(link).toHaveAttribute("href", "https://developer.spotify.com/policy");
  });

  it("offers no account connection and makes no requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await openPlaylistMode();

    expect(within(note()).queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /connect|log ?in|sign ?in/i }),
    ).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps manual selection, the remembered mood, and recommendations working", async () => {
    window.localStorage.setItem(SELECTED_MOOD_STORAGE_KEY, "upbeat");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(UPBEAT)),
    );
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("radio", { name: "Upbeat" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Get recommendations" }));

    expect(await screen.findByRole("heading", { name: /feeling upbeat/i })).toBeInTheDocument();
    expect(screen.getByText("Mood chosen manually")).toBeInTheDocument();
    expect(window.localStorage.getItem(SELECTED_MOOD_STORAGE_KEY)).toBe("upbeat");
  });
});
