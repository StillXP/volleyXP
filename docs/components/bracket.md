# Bracket

## Overview

Bracket draws a tournament, single or double elimination, from its teams and results. It is VolleyXP's flagship part, rebuilt on Squilp from VolleyXP's own bracket: the model that seeds teams and moves winners and losers on is kept as it was, and the drawing, the match card and the match details are rebuilt on Squilp's components and semantic tokens to look as VolleyXP's do (0084, 0088). It lives in VolleyXP's product layer, not in Squilp (0004). Status: Beta on web, iOS and Android.

```tsx
import { Bracket } from '@volleyxp/react'; // or '@volleyxp/react-native'

<Bracket
  teams={[{ id: 't1', name: 'Lopez/Reyes', seed: 1 } /* … */]}
  matches={[{ matchId: 'r1-m1', status: 'completed', winnerId: 't1', team1Score: { setScores: [21, 21], totalSets: 2 }, team2Score: { setScores: [15, 18], totalSets: 0 } }]}
  format="single"
/>
```

## When to use

- To show a tournament's elimination rounds, with results as they come in.
- **Single elimination:** one loss and a team is out.
- **Double elimination:** a winners bracket, a losers bracket and a grand final.
- For pool play, use [Standings table](standings-table.md).

## Anatomy

- **Rounds** in columns, named above in capitals, joined by dashed lines in `color.border.strong`. Each match sits midway between the two that feed it, and the lines leave and reach each card at the middle of its teams. In double elimination the grand final ends the winners' row and the losers bracket sits under it.
- **Match card:** a fixed width (`size.card.sm`, `text.strong.md`, `text.strong.sm`, 280px, as in VolleyXP), with names too long for it cut short with an ellipsis; a thick frame, square at the start where the short id (W1, L3, GF) sits; two rows with seed, team name, set scores and sets won; then the status in capitals and the court and time. The winner is in bold (`text.strong.md` for the name and set count, `text.strong.sm` for each set it won), has a filled `color.background.success` set count and is named "won" for screen readers, so the result never relies on color alone. Teams not known yet show where they come from, such as "Winner of Quarterfinal - W2", in italics and `color.text.muted`.
- **Team path:** on the web, the pointer on a team highlights its rows in every match, green where it won, red where it lost and gray before the result, and turns the lines of the matches it won solid `color.border.success`. It adds to what the cards say; nothing depends on it.
- **Match details (MatchView):** pressing a match opens a dialog with the bracket section, the match name and status, the score, the time and court, the bracket paths (where the winner and loser go, with View to move to those matches), and Watch live or Watch replay, Share and Close.
- **Byes** keep their place, so the lines still meet, but show nothing.

## Variants and states

- **format:** `single` (default) or `double`.
- **Match status:** upcoming (`color.text.info`), live (`color.text.live`) or completed (`color.text.success`), always written out.
- **Bracket paths:** gray before the match; once it is over, green for the winner's and red for the loser's, each named for its team, such as "Lopez/Reyes advance to".
- **Phones:** below the medium size class of its own width, Bracket shows one round at a time, with Previous round and Next round buttons and the round's name, with its `roundNote`, between them.

## Platform notes

- **Web:** the rounds scroll sideways when they are wider than the page. Arrow keys move through the matches. The details open in a modal `<dialog>`, centered, with the actions stacked on phones. Share uses the system share sheet where there is one and copies the link elsewhere.
- **iOS and Android:** each match is a button in a list for the round on phones, as wide as the screen; on tablets every round is drawn and scrolls sideways. Arrow keys and the team path are not supported: screen readers move through the matches in order. The details open as a sheet (a page sheet on iOS, full screen on Android); Share shows only when `shareUrl` is given.
- Squilp's Dialog and Sheet, in wave 3, will take over MatchView's frame.
- **Figma:** the Bracket page of the Squilp Figma library has a Match card component set, a single elimination example and the match details, built from the Squilp library (0092). Keep it in step when MatchCard, Bracket or MatchView change.
- Screenshots come with the Beta release.

## Accessibility

- **Role:** on the web, a tree named "Bracket", with a tree item for each match at its depth from the final, one tab stop for the whole bracket. On iOS and Android, a button for each match.
- **Announced:** a match's summary, such as "Quarterfinal - W1: Lopez/Reyes against Fischer/Mbeki, Completed, 2 to 0 in sets, won by Lopez/Reyes". The drawn card is hidden from screen readers, as the summary says the same.
- **Keyboard (web):** Tab reaches the bracket. Up and Down move within a round. Right moves to the match the winner plays next; Left to the first match that feeds it. Home and End go to the first and last match. Enter or Space opens the details, a dialog named by the match that takes focus; Tab stays inside it; Escape or Close closes it and returns focus to the match.
- **Test record:** tested on 2026-12-13 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android, with MatchCard and MatchView. macOS VoiceOver is not tested yet (0024).

## Tokens

`color.border.strong`, `color.border.default`, `color.border.success`, `color.border.danger`, `color.border.focus`, `color.background.raised`, `color.background.modal`, `color.background.subtle`, `color.background.success`, `color.background.success-subtle`, `color.background.danger`, `color.background.danger-subtle`, `color.text.on-success`, `color.text.on-danger`, `color.text.accent`, `color.text.muted`, `color.text.info`, `color.text.live`, `color.text.success`, `color.text.danger`, `border.width.thin`, `border.width.thick`, `radius.control`, `radius.container`, `radius.pill`, `size.control.md`, `size.icon.*`, `size.overlay.md`, `size.card.sm`, `elevation.modal`, `font.weight.*`, `motion.duration.fast`, `space.inline.*`, `space.stack.*` and `space.inset.*`.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `teams` | `{ id, name, seed }[]` | Required | The bracket's size comes from how many there are |
| `matches` | `BracketMatchData[]` | `[]` | Results and schedule by match id: `r1-m1`, `lb-r1-m1`, `gf-m1` |
| `format` | `single`, `double` | `single` | |
| `label` | string | `Bracket` | Its name for screen readers |
| `roundNote` | `(matchId) => string` | none | A line under each round's name, such as "Best of 3 to 21", asked for with the id of the round's first match |
| `renderMatchActions` | `(matchId) => ReactNode` | none | Content in an open match's details, under the score, such as scoring controls |

MatchCard and MatchView are exported too. MatchCard takes `title` (the event and round above the teams, for lists that mix them; left out with `scoreOnly` or `centered`), `highlightedTeamId`, `scoreOnly` and `centered` (room above the teams as tall as the status line, so a bracket's lines meet the middle of the teams), and on the web `onTeamHover` and `onTeamLeave`. MatchView takes `match` (from `bracketView`), `open`, `onClose`, `onNavigate`, `shareUrl` and `children`.

`@volleyxp/core` also exports `bracketView`, which builds what Bracket draws, so a server or another screen can use the same rounds, titles and paths.

## Do and don't

- **Do** give every team a seed: the first round is drawn from the seeds.
- **Do** keep the match ids as the model makes them, so results land on the right match.
- **Don't** put Bracket in a container narrower than a match card on a tablet: below the medium size class it switches to one round at a time.

## Changelog

- MatchCard takes `title`, for the lists on a tournament's pages (0156). Brackets look the same.
- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its page in the Squilp Figma library (0092).
- The winner is in bold, as in VolleyXP, with the new strong text styles (0091).
- Cards are VolleyXP's fixed width with long names cut short, the lines meet each card at the middle of its teams, and a highlighted row no longer covers the card's rounded border (0090).
- Matches VolleyXP's look (0088): dashed lines, the team path, the thick square-edged card, italic placeholders, the grand final in the winners' row, and match details in MatchView instead of a Popover. "Final" as a status is now "Completed".
- First version, at Alpha, rebuilt from VolleyXP's bracket.
