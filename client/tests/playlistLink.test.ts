import { describe, expect, it } from "vitest";
import { parsePlaylistLink, playlistFromId } from "../src/spotify/playlistLink";

const ID = "37i9dQZF1DXcBWIGoYBM5M";
const EMBED = `https://open.spotify.com/embed/playlist/${ID}`;

function embedFor(input: string) {
  const result = parsePlaylistLink(input);
  if (!result.ok) throw new Error(`expected ${input} to be accepted: ${result.message}`);
  return result.playlist;
}

function problemFor(input: string) {
  const result = parsePlaylistLink(input);
  if (result.ok) throw new Error(`expected ${input} to be rejected`);
  return result.problem;
}

describe("parsePlaylistLink", () => {
  it.each([
    `https://open.spotify.com/playlist/${ID}`,
    `https://open.spotify.com/playlist/${ID}?si=a1b2c3d4e5f6`,
    `https://open.spotify.com/playlist/${ID}/`,
    `  https://open.spotify.com/playlist/${ID}  `,
    `open.spotify.com/playlist/${ID}`,
    `HTTPS://OPEN.SPOTIFY.COM/playlist/${ID}`,
    `https://open.spotify.com/intl-de/playlist/${ID}?si=x`,
    `https://open.spotify.com/intl-pt-BR/playlist/${ID}`,
    `https://open.spotify.com/embed/playlist/${ID}?utm_source=generator`,
    `https://open.spotify.com/playlist/${ID}#top`,
    `spotify:playlist:${ID}`,
  ])("accepts %s and rebuilds the official embed URL from the ID only", (input) => {
    expect(embedFor(input)).toEqual({
      id: ID,
      embedUrl: EMBED,
      openUrl: `https://open.spotify.com/playlist/${ID}`,
    });
  });

  it("never carries query strings or fragments into the embed URL", () => {
    const { embedUrl } = embedFor(
      `https://open.spotify.com/playlist/${ID}?si=1&autoplay=1&x=%3Cscript%3E#frag`,
    );
    expect(embedUrl).toBe(EMBED);
  });

  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["my chill playlist", "not-a-link"],
    ["https://", "not-a-link"],
    [`https://spotify.link/AbCdEf123`, "short-link"],
    [`https://spotify.app.link/AbCdEf123`, "short-link"],
    [`https://evil.example/playlist/${ID}`, "not-spotify"],
    [`https://open.spotify.com.evil.example/playlist/${ID}`, "not-spotify"],
    [`https://spotify.com/playlist/${ID}`, "not-spotify"],
    [`http://open.spotify.com/playlist/${ID}`, "not-spotify"],
    [`https://open.spotify.com:8443/playlist/${ID}`, "not-spotify"],
    [`https://user:pass@open.spotify.com/playlist/${ID}`, "not-spotify"],
    [`javascript:alert(1)//open.spotify.com/playlist/${ID}`, "not-a-link"],
    [`<iframe src="https://open.spotify.com/embed/playlist/${ID}"></iframe>`, "not-a-link"],
    [`https://open.spotify.com/track/${ID}`, "not-a-playlist"],
    [`https://open.spotify.com/album/${ID}`, "not-a-playlist"],
    [`https://open.spotify.com/user/someone`, "not-a-playlist"],
    [`https://open.spotify.com/playlist/${ID}/extra`, "not-a-playlist"],
    [`spotify:track:${ID}`, "not-a-playlist"],
    [`https://open.spotify.com/playlist/`, "bad-id"],
    [`https://open.spotify.com/playlist/short`, "bad-id"],
    [`https://open.spotify.com/playlist/${ID}x`, "bad-id"],
    [`https://open.spotify.com/playlist/${ID.slice(0, 21)}%22`, "bad-id"],
    [`spotify:playlist:not-valid`, "bad-id"],
  ])("rejects %j as %s with a helpful message", (input, problem) => {
    const result = parsePlaylistLink(input);
    expect(result.ok).toBe(false);
    expect(problemFor(input)).toBe(problem);
    if (!result.ok) expect(result.message.length).toBeGreaterThan(10);
  });

  it("refuses to build an embed from an invalid ID", () => {
    expect(() => playlistFromId("../../evil")).toThrow("Invalid Spotify playlist ID");
  });
});
