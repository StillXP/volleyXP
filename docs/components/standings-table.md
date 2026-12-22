# Standings table

## Overview

Standings table shows a pool's standings on Squilp's Data table: rank, team, played, record and set ratio, with the teams that reach the playoffs marked (0127). It lives in VolleyXP's product layer. Status: Beta on web, iOS and Android.

```tsx
import { StandingsTable } from '@volleyxp/react'; // or '@volleyxp/react-native'

<StandingsTable
  caption="Pool A standings"
  advancing={2}
  teams={[
    { teamId: 'dig-deep', name: 'Dig Deep', href: '/teams/dig-deep', wins: 4, losses: 0, setsWon: 8, setsLost: 1 },
    { teamId: 'net-gains', name: 'Net Gains VC', wins: 3, losses: 1, setsWon: 6, setsLost: 3 },
  ]}
/>
```

## When to use

- For pool play, where teams are ranked by their results.
- For elimination rounds, use Bracket.

## Anatomy

Data table with five columns: Rank, Team (Team identity, as the row header), Played, Record and Set ratio. Teams that reach the playoffs carry a success Badge, "Playoffs", and a note under the table says how many teams reach them.

## Variants and states

- **Order:** give the teams in standing order: the app knows the tournament's tiebreakers. A team without `rank` takes its place in the list. Two teams with the same `rank` are tied: "T-3rd".
- **Sorting:** it opens sorted by rank; people can sort by rank, played, record (by wins) or set ratio.
- **advancing:** how many teams reach the playoffs. Leave it out in a pool with no playoffs.
- **Destinations:** once its next stop is settled, a team can show where it goes next beside its name: `destination: { label, tone?, href? }`, such as `{ label: 'Gold bracket', tone: 'success', href: '/brackets/gold' }`, as Squilp's Tag (0148). With `href`, the tag is a link with the forward arrow; `onDestinationPress` routes it in the app. A team that is out gets `{ label: 'Eliminated' }`: a plain neutral tag, gray rather than red, with no link. It takes the Playoffs badge's place for that team. Standings table does not know when the pool is final, so the app passes destinations once they are settled.
- **Phones:** each team becomes a card, as Data table's do.

## Platform notes

- **Web and iOS and Android:** the same, on each platform's Data table.
- **Figma:** a Standings table component set, layout table or stacked, on its page in the Squilp Figma library, built from the library's Data table cells, Badge and Team identity (0130).
- Screenshots come with the Beta release.

## Accessibility

- **Role:** a table named by its caption, with each team as its row's header.
- **Announced:** ranks, records and ratios as Squilp's formatting helpers say them, such as "tied for 3rd" and "4 wins, 0 losses". The playoffs are said in words by the badge and the note, never by color alone. A destination link is named with the team, "Net Gains advances to Gold bracket", since it sits apart from the name.
- **Test record:** tested on 2026-12-16 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android. macOS VoiceOver is not tested yet (0024). Destinations are not tested with screen readers yet.

## Tokens

Data table's, Badge's, Tag's and Team identity's tokens, `color.text.muted`, `space.stack.sm`, `space.inline.sm`, and the `body.sm` text style.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `teams` | `{ teamId, name, crest?, href?, wins, losses, setsWon, setsLost, rank?, destination? }[]` | required | In standing order. `destination`: `{ label, tone?, href? }`, in place of Playoffs |
| `caption` | string | required | Names the table |
| `hideCaption` | boolean | `false` | Keeps the caption for screen readers only |
| `advancing` | number | none | How many teams reach the playoffs |
| `query` | string | none | Keeps the teams whose names contain it |
| `onTeamPress` | `(teamId) => void` | none | Called when a team is pressed; without it, a team with `href` is a link |
| `onDestinationPress` | `(teamId) => void` | none | Called in place of following a destination's `href`, for the app's own routing |

## Changelog

- Destinations: where each team goes next, as a link tag in place of Playoffs (0148).
- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its Figma component and Code Connect template.
- First version, at Alpha.
