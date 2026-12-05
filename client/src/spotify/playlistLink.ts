/**
 * Turns a Spotify playlist share link into the official embed address.
 *
 * Only the playlist ID is taken from what the user pastes. The embed URL is
 * rebuilt from a fixed origin and path, so nothing the user typed (other hosts,
 * paths, query strings, or HTML) is ever rendered. TasteSync never fetches the
 * playlist, its tracks, or any other Spotify data.
 */

/** Spotify IDs are base-62 strings; the ones Spotify issues are 22 characters long. */
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
/** Localized share links put a language segment first, like /intl-de/playlist/{id}. */
const INTL_SEGMENT = /^intl-[a-z]{2}(?:-[A-Za-z]{2})?$/;
/** Hosts that only redirect; resolving them would mean fetching from Spotify. */
const SHORT_LINK_HOSTS = new Set(["spotify.link", "spotify.app.link"]);

export const SPOTIFY_EMBED_ORIGIN = "https://open.spotify.com";

export interface SpotifyPlaylist {
  id: string;
  /** The official embed player address, built only from the ID. */
  embedUrl: string;
  /** A canonical link to open the playlist on Spotify, also built only from the ID. */
  openUrl: string;
}

export type PlaylistLinkProblem =
  "empty" | "not-a-link" | "short-link" | "not-spotify" | "not-a-playlist" | "bad-id";

export type PlaylistLinkResult =
  | { ok: true; playlist: SpotifyPlaylist }
  | { ok: false; problem: PlaylistLinkProblem; message: string };

const MESSAGES: Record<PlaylistLinkProblem, string> = {
  empty: "Paste a Spotify playlist link, or skip it and just answer the questions.",
  "not-a-link":
    "That doesn't look like a link. In Spotify, choose Share → Copy link to playlist, then paste it here.",
  "short-link":
    "Short spotify.link addresses can't be used. Open the link, then copy the full open.spotify.com/playlist/… address.",
  "not-spotify": "Only playlist links from open.spotify.com can be shown.",
  "not-a-playlist":
    "That Spotify link isn't a playlist. Use a link that contains /playlist/ (not a song, album, or profile).",
  "bad-id":
    "That playlist link looks incomplete. Copy it from Spotify again and paste the whole link.",
};

function fail(problem: PlaylistLinkProblem): PlaylistLinkResult {
  return { ok: false, problem, message: MESSAGES[problem] };
}

/** Builds the embed and open links for a known-good playlist ID. */
export function playlistFromId(id: string): SpotifyPlaylist {
  if (!SPOTIFY_ID.test(id)) throw new Error("Invalid Spotify playlist ID");
  return {
    id,
    embedUrl: `${SPOTIFY_EMBED_ORIGIN}/embed/playlist/${id}`,
    openUrl: `${SPOTIFY_EMBED_ORIGIN}/playlist/${id}`,
  };
}

/**
 * Accepts links like https://open.spotify.com/playlist/{id}?si=…, with or
 * without the https:// prefix, a trailing slash, or an /intl-xx/ segment, and
 * the spotify:playlist:{id} URI from the desktop app.
 */
export function parsePlaylistLink(input: string): PlaylistLinkResult {
  const text = input.trim();
  if (text === "") return fail("empty");

  const uri = /^spotify:playlist:([^:\s]+)$/i.exec(text);
  if (uri) return SPOTIFY_ID.test(uri[1]!) ? okFromId(uri[1]!) : fail("bad-id");
  if (/^spotify:/i.test(text)) return fail("not-a-playlist");

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return fail("not-a-link");
  }

  const host = url.hostname.toLowerCase();
  if (SHORT_LINK_HOSTS.has(host)) return fail("short-link");
  if (
    host !== "open.spotify.com" ||
    url.protocol !== "https:" ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    return fail(host.includes(".") ? "not-spotify" : "not-a-link");
  }

  const segments = url.pathname.split("/").filter((segment) => segment !== "");
  if (segments[0] && INTL_SEGMENT.test(segments[0])) segments.shift();
  // Accept an embed link pasted back in, too.
  if (segments[0] === "embed") segments.shift();
  if (segments[0] !== "playlist" || segments.length > 2) return fail("not-a-playlist");
  const id = segments[1];
  if (!id || !SPOTIFY_ID.test(id)) return fail("bad-id");
  return okFromId(id);
}

function okFromId(id: string): PlaylistLinkResult {
  return { ok: true, playlist: playlistFromId(id) };
}
