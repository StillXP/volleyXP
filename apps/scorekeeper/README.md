# Scorekeeper

A small Expo app for entering scores offline and syncing when back online, built only from Squilp (Squilp decisions 0015, 0016 and 0132). It is where the live and network states are proven: a score entered offline is never lost, and the scorer always knows whether it has reached the server.

```sh
pnpm --filter @volleyxp/scorekeeper dev         # starts Metro; scan the QR code with Expo Go
pnpm --filter @volleyxp/scorekeeper android     # opens the running Android emulator
pnpm --filter @volleyxp/scorekeeper test:run    # Jest
```

It uses only modules Expo Go has, so it runs on an iPhone with no Apple Developer account.

## What it does

- **Matches:** today's matches for this scorer, each with Live or Final, and how many points have not been sent.
- **Scoring:** a point button for each team, Undo, the sets so far, and whether the server has every point. Indoor matches are best of five to 25, with the fifth set to 15; beach matches are best of three to 21, with the third set to 15. Every set is won by two.
- **Offline:** every point is stored on the phone before it counts as entered, and sent in order when the server can be reached. A warning banner says the app is offline; a toast says when the scores are sent.
- **Couldn't send:** a send the server refuses keeps every point, with a Try again button.
- **Stale:** when the matches could not be loaded, the app shows the last list with the time it was loaded and a Refresh button.

## The server

The server is a stand-in that runs inside the app (`src/server.ts`), so the offline and couldn't-send states can be tried on any device. The Matches screen's **Test the connection** card turns it off and on, and can make it refuse the next send. Turning off the phone's connection works too: the app watches it with NetInfo. VolleyXP's API replaces the stand-in later, behind the same `Server` interface.

## Code

| Path | What it holds |
| --- | --- |
| `app/` | Expo Router's screens: the matches list and a match |
| `src/scoring.ts` | Rally scoring, worked out from the points entered; scores are never stored |
| `src/queue.ts` | The points kept on the phone and sent in order |
| `src/server.ts` | The stand-in server |
| `src/ScorekeeperProvider.tsx` | The app's state: matches, the queue and the connection |
| `src/MatchesScreen.tsx`, `src/MatchScreen.tsx` | The screens, from Squilp components only |
