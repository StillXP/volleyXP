# Pool sheet

## Overview

Pool sheet shows every team's result against every other team in a pool, as a paper pool sheet does: a row for each team and a column for each opponent, on Squilp's Data table (0146). It lives in VolleyXP's product layer. Status: Alpha on web, iOS and Android.

```tsx
import { PoolSheet } from '@volleyxp/react'; // or '@volleyxp/react-native'

<PoolSheet
  caption="Pool A sheet"
  teams={[
    { teamId: 'dig', name: 'Dig Deep', seed: 1 },
    { teamId: 'sand', name: 'Sandstorm', seed: 5 },
  ]}
  matches={[{ matchId: 'm1', team1Id: 'dig', team2Id: 'sand', status: 'completed', sets: [[15, 21]] }]}
  onMatchPress={(matchId) => openMatch(matchId)}
/>
```

## When to use

- For pool play, beside Standings table: the sheet shows each match, the standings show where the teams finish.
- For elimination rounds, use Bracket. For a pool's matches in playing order, use Schedule list.

## Anatomy

Data table with a Team column, which names each row, and a column for each team in the pool, in seed order. Each cell is the row team's match against the column team:

- **Won:** a check icon and the score on a success surface.
- **Lost:** a cross icon and the score on a danger surface.
- **Live:** "Live" and the score so far, in the live color.
- **Upcoming:** when and where, such as "Court 2, 2:00 PM", or "Upcoming".
- **Not scheduled:** for two teams with no match between them.
- **The team's own cell:** an empty block.

## Variants and states

- **Scores:** a one-set match shows its points, such as "15–21". A longer match shows the sets won, such as "2–1".
- **Both sides:** each match shows twice, once in each team's row, each from that team's side, so a team's whole record reads across its row.
- **Forfeits:** "Forfeit", with the check or cross for the team that won or lost by it.
- **onMatchPress:** turns each result into a button that opens the match, as Bracket's do. Without it, the results are text.
- **Pool sizes:** 2 to 8 teams. A sheet too wide for its space scrolls sideways: on the web inside its region, with the Team column and the caption kept in place; on tablets each column keeps room for a score and its icon. Scores never break across lines.
- **Phones:** below the medium size class each team becomes a card listing its matches, as Data table's rows do. The team's own empty cell is still listed in its card: Data table has no way to leave out one cell of one row yet.

## Platform notes

- **Web and iOS and Android:** the same, on each platform's Data table.
- **Figma:** a Pool sheet component, and a Pool match component for its cells, on the Pool sheet page of the Squilp Figma library.

## Accessibility

- **Role:** a table named by its caption, with each team as its row's header and each opponent as a column header.
- **Announced:** each result as a sentence from the row team's side, such as "Dig Deep lost to Sandstorm, 15 to 21" or "Sandstorm against Block Party, upcoming, Court 2, 2:00 PM". The icon and the words carry the result; color is never alone (WCAG 1.4.1). A seed is read "seed 1".
- **Test record:** not tested with screen readers yet.

## Tokens

Data table's and Icon's tokens, `color.background.success-subtle`, `color.border.success`, `color.background.danger-subtle`, `color.border.danger`, `color.background.subtle`, `color.border.default`, `color.border.focus`, `color.text.live`, `color.text.muted`, `radius.control`, `size.control.md`, `space.inset.sm`, `space.inline.xs`, and the `body-sm` and `caption` text styles.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `teams` | `{ teamId, name, seed? }[]` | required | In seed order; rows and columns follow it. 2 to 8 teams |
| `matches` | `{ matchId, team1Id, team2Id, status, sets?, forfeitWinnerId?, detail? }[]` | required | `status` is `upcoming`, `live` or `completed`; `sets` lists each set's points, the first team's first |
| `caption` | string | required | Names the sheet |
| `hideCaption` | boolean | `false` | Keeps the caption for screen readers only |
| `onMatchPress` | `(matchId) => void` | none | Makes each result a button |
