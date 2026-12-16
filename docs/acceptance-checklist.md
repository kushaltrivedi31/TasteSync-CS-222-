# TasteSync acceptance checklist

Status as of 2026-12-04. Items are split by **how** they were checked, so automated, manually
verified, and pending items are never mixed.

- **Automated:** covered by the test suites in this repository. They run in CI on every push and
  pull request.
- **Manually verified:** one-off local checks on 2026-12-04 against a production build
  (`npm run build`, then `npm start`), with no Google keys configured. They were run with a
  scripted Chromium browser and HTTP requests, not by a person at a screen, and they aren't part
  of CI. Re-check them before a demo.
- **Pending:** needs real Google keys, a real Spotify playlist in a normal browser, or real
  participants.

Google and Spotify are never contacted by the automated tests. Google is mocked, and the Spotify
player is stubbed or blocked, so **passing tests don't show that Google or Spotify work live.**

## Automated

Results from the 2026-12-04 local run:

| Check                                                     | Result                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run lint`                                            | Passed                                                                         |
| `npm run format:check`                                    | Passed                                                                         |
| `npm run typecheck`                                       | Passed (client, server, shared, e2e)                                           |
| `npm run coverage`: client (Vitest + jsdom)               | 155 tests passed. Lines 98.27% (628/639), branches 92.29% (635/688)            |
| `npm run coverage`: server (Vitest)                       | 167 tests passed. Lines 99.18% (244/246), branches 93.61% (176/188)            |
| Coverage thresholds (80% lines, 70% branches per project) | Enforced. An unmet threshold fails the run (checked with a temporary override) |
| `npm run build` (from clean `dist` folders)               | Passed                                                                         |
| `npm run test:e2e` (Chromium)                             | 7 tests passed                                                                 |

What those suites cover:

- [x] All five moods return three recommendations (server engine and API tests).
- [x] Asking with no mood selected shows a validation message. Changing the mood corrects the
      results, and overlapping requests never show the wrong mood.
- [x] The remembered manual mood is restored after a reload, and the quiz and playlist flows never
      overwrite it.
- [x] Quiz: progress, required answers, **Back**, **Restart**, scoring and tie-breaks, confirm or
      change, and source labels.
- [x] Playlist: link validation (accepted forms and rejected hosts, paths, schemes, short links,
      and HTML), the embed URL built from the ID only, the private/unavailable notice, removing the
      playlist, all three answers required, all 27 answer combinations, tie-break, confirm or
      change, **Back**, **Clear answers**, working with no link, a blocked player (e2e), the API
      receiving only `{ mood, source }`, and source labels.
- [x] The automatic Spotify detection notice says "Not available", has no connect button, and
      makes no requests.
- [x] Favorites save, restore, remove, and clear. History keeps five entries and can be cleared.
      The dietary filter works, with an empty state (component and browser tests).
- [x] Not this hides an idea and keeps it hidden after reload. Show hidden ideas restores it.
      Pick one for me marks one card and says the choice was random; Pick again marks a different
      card. Copy idea writes the mood, food, and reason, and a blocked clipboard is reported.
      Hiding the idea whose restaurants are open clears those results.
- [x] Demo restaurants: results, empty results, unsupported city, empty city, retry after a
      failure, and overlapping lookups.
- [x] Google mode (mocked): city and location searches, not configured, quota, provider error,
      timeout, rate limit, empty results, denied, unavailable, or timed-out location, retry, and
      stale responses ignored.
- [x] Map (mocked Maps classes): markers, fitting the map to the results, selecting a card or a
      marker, the map failing to load or rejecting the key while the list keeps working, and no
      browser key.
- [x] Keyboard-only mood selection (component and e2e tests).
- [x] Production server: the page, hashed assets with long caching, page paths falling back to the
      app, a 404 for missing files, and JSON 404s for unknown API routes.

## Manually verified (local, 2026-12-04)

- [x] Clean `npm run build`, then `npm start`. The server reported serving the built app. `/`,
      `/some/deep/page`, and `/history?x=1` returned the page with `Cache-Control: no-cache`.
      Both hashed assets returned 200 with `max-age=31536000, immutable`. `/assets/missing.js`
      and `/favicon.ico` returned 404, as did a POST to a page path. `/api/health` returned
      `{"status":"ok"}` and `/api/nope` returned a JSON `NOT_FOUND` 404.
- [x] API on the production server: `source: "playlist"` was echoed, an unknown source got 400,
      bad JSON got 400 `INVALID_JSON`, and Google search with no key got 503
      `PLACES_NOT_CONFIGURED`.
- [x] Browser pass on the production server (desktop, 1280px):
  - All five moods each showed three ideas.
  - History showed five entries.
  - Saving a favorite worked, and the Vegan filter left one idea.
  - After a reload, the remembered mood and favorites were still there.
  - Google mode without a key showed its explanation, and the switch to the labeled demo list
    worked.
  - The only console error was the browser's own log of that expected 503.
- [x] Phone width (375px):
  - No horizontal scrolling on the start screen, the playlist screen with the player, the
    playlist result, or the results.
  - Screenshots were reviewed by eye.
  - With location access refused, the page showed "Location access was blocked. Enter a city
    instead, or allow location in your browser settings."
- [x] Keyboard only:
  - The whole quiz could be completed, and focus landed on the "Your food vibe" heading.
  - The playlist link could be entered and submitted with Enter, and the three questions answered
    with Space and Tab.
  - Focus landed on the "Your playlist's food vibe" heading.

Bugs found during these checks: none in the app. The only problems were locators in my own new
test and exploration scripts, fixed before the final run.

## Pending

**Google (needs keys; see the README's "Google Maps setup" and "Google verification status"):**

- [ ] A city search returns real places with working Google Maps links.
- [ ] **Use my location** returns nearby places after you allow location access.
- [ ] The real map loads. Markers fit the results, and selecting a marker or a card works both ways.
- [ ] A browser key with the wrong referrer shows "The map couldn't load", and the list still works.
- [ ] Quota and provider errors show the right messages with real Google responses.
- [ ] Optional details (`GOOGLE_PLACES_INCLUDE_DETAILS=true`) match Google Maps, and billing shows
      the expected SKU.

**Spotify (needs a real browser and playlists):**

- [ ] A real public playlist link shows Spotify's player, and it plays.
- [ ] A private or deleted playlist shows Spotify's own message inside the player, and the page's
      note and the questions still make sense.
- [ ] A localized link (`/intl-xx/playlist/…`) copied from the Spotify app displays.

**People and hosting:**

- [ ] A check by a person on a real phone (iOS Safari and Android Chrome) and with a screen
      reader.
- [ ] Usability study with five students ([study sheet](usability-study.md)). No results have
      been collected.
- [ ] Hosting. TasteSync isn't deployed anywhere.
