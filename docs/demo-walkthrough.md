# TasteSync demo walkthrough

A five-minute script for showing the main flows and the fallbacks. It works with no API keys:
Google search shows its "not set up" message, and the labeled demo list covers restaurants.

## Setup

```bash
npm ci
npm run build
npm start            # one server for the app and API: http://localhost:3001
```

Use a fresh browser profile or clear site data first, so no remembered mood, favorites, hidden
ideas, or history are left over. For Google results and the map, add the keys from the README's
"Google Maps setup" section to `.env` before building.

## 1. Pick a mood (about 1 minute)

1. Point out the three ways to start: **Pick your mood**, **Find your food vibe**, and **Bring
   your Spotify playlist**.
2. Select **Get recommendations** with no mood chosen. A message asks for a mood first.
3. Choose **Calm** and select **Get recommendations**. Three ideas appear, each with a reason,
   labeled **Calm** and **Mood chosen manually**.
4. Select **Save favorite** on one card. It appears under **Saved favorites**.
5. Select **Not this** on a different card. It disappears. Select **Show hidden ideas** to bring
   it back, then **Pick one for me**. One card is marked **Picked for you**, and the note says
   the choice was random. **Pick again** marks a different card.
6. Set **Food preference** to **Vegan options**, read the note that tags aren't allergy
   guarantees, then set it back to **All food ideas**.
7. Reload the page. **Calm** is still selected (the remembered manual mood).

## 2. Find restaurants, including the fallback (about 1 minute)

1. Select **Find restaurants** on **Ramen**.
   - Without a server key: Google search explains it isn't set up. Select **Use the
     Champaign-Urbana, IL demo list**. Results are labeled **Demo data**.
   - With keys: Google results appear as numbered cards and map markers. Select **Show on map**
     on a card, then click a marker.
2. Type `Chicago` in the city box and press Enter while the demo list is selected. TasteSync
   explains that the demo list only covers Champaign-Urbana instead of showing other results.

## 3. Food vibe quiz (about 1 minute)

1. Select **Find your food vibe** and answer the five questions. Use **Back** once to show that
   answers are kept.
2. The result explains the match using your own answers.
3. Select **Choose a different vibe**, pick another mood, and request food ideas. The label
   reads "Mood chosen manually (quiz suggested …)".

## 4. Bring your Spotify playlist (about 1.5 minutes)

1. Select **Bring your Spotify playlist**.
2. Paste `https://example.com/playlist` and select **Show playlist**. An error explains that only
   open.spotify.com playlist links work, and nothing is shown.
3. Paste a public playlist link (in Spotify: Share → Copy link to playlist). Spotify's own player
   appears. Point out the note: a private or deleted playlist may not display, and TasteSync
   can't check.
4. Answer **Relaxed**, **A mix**, **Refreshing**. Point out "Food matches are based on how you
   describe your playlist."
5. Select **See my food vibe** (Calm), then **Get Calm food ideas**. The label reads "Mood from
   how you described your playlist".
6. Fallback: select **Back to my answers** and continue without a link (or with the player not
   loading). The questions still work.
7. Read the **Automatic Spotify mood detection: Not available** note and explain the change: the
   original plan to infer a mood from listening data isn't allowed by Spotify's Developer Policy,
   so the user describes the playlist instead.

## 5. Wrap-up (about 30 seconds)

- Select **Pick your mood**: the remembered manual mood is unchanged by the quiz or playlist.
- Expand **Recent recommendations** to show the local history, then **Clear history**.
- Mention the checks: `npm run check` (lint, format, types, tests with coverage thresholds, build)
  and `npm run test:e2e`, all with Google and Spotify mocked or stubbed.
