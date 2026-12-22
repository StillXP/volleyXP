# Schedule list

## Overview

Schedule list shows matches under headings, grouped by day, court or round, with tabs to choose the grouping (0128). It lives in VolleyXP's product layer, built from Squilp's Heading, List, Badge and Tabs. Status: Beta on web, iOS and Android.

```tsx
import { ScheduleList } from '@volleyxp/react'; // or '@volleyxp/react-native'

<ScheduleList
  timeZone="America/Chicago"
  groupings={['day', 'court', 'round']}
  matches={[
    { matchId: 'm1', team1: 'Dig Deep', team2: 'Net Gains VC', start: '2026-03-14T15:00:00Z', court: 'Court 2', round: 'Pool A', status: 'completed', result: '2–0', href: '/matches/m1' },
  ]}
/>
```

## When to use

- For a tournament's or a team's matches, by when, where or in which round they are played.
- For elimination rounds drawn as a tree, use Bracket.

## Anatomy

Each group is a heading in `heading.xs` over a List. Each row is a match: the teams as the title, then the time and whichever of the court and the round the grouping does not already say. A live match carries a Live badge; a played one its result, or Final.

## Variants and states

- **groupings:** `['day']` by default. With more than one, tabs named "Group matches by" choose between them.
- **Order:** days and rounds in time order, courts in natural order (Court 2 before Court 10), matches in time order in each group. Matches with no court or round come last.
- **Pressable rows:** with `href` a row is a link; with `onMatchPress` a button.
- **Empty:** "No matches scheduled".

## Platform notes

- **Web and iOS and Android:** the same.
- **Time zones:** times and days are the venue's, in `timeZone`; the zone is named when the viewer's clock shows another time.
- **Figma:** a Schedule list component set, with and without tabs, on its page in the Squilp Figma library, built from the library's Heading, List, Badge and Tabs.
- Screenshots come with the Beta release.

## Accessibility

- **Role:** each group is a heading at `headingLevel` and a list named by it. Tabs, when shown, follow Tabs' pattern.
- **Announced:** each match's teams, time, court and round, then its status in words.
- **Test record:** tested on 2026-12-16 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android. macOS VoiceOver is not tested yet (0024).

## Tokens

Heading's, List's, Badge's and Tabs' tokens, `color.text.muted`, `space.stack.sm`, `space.stack.lg`, and the `body.md` text style.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `matches` | `{ matchId, team1, team2, start, court?, round?, status, result?, href? }[]` | required | |
| `groupings` | `day`, `court`, `round` | `['day']` | Tabs show with more than one |
| `groupBy`, `defaultGroupBy`, `onGroupByChange` | `day`, `court`, `round` | the first grouping | |
| `timeZone` | string | the viewer's | The venue's time zone |
| `headingLevel` | 2 to 6 | 2 | |
| `onMatchPress` | `(matchId) => void` | none | Makes rows buttons |

## Changelog

- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its Figma component and Code Connect template.
- First version, at Alpha.
