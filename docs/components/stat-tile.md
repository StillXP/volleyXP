# Stat tile

## Overview

Stat tile shows one figure with its label on a Card, with an optional detail and how the figure has moved (0126). It lives in VolleyXP's product layer and is a candidate for core. Status: Beta on web, iOS and Android.

```tsx
import { StatTile } from '@volleyxp/react'; // or '@volleyxp/react-native'

<StatTile label="Matches won" value={9} detail="of 12 played" change={{ text: '+3 since last week', label: 'up 3 since last week', tone: 'positive' }} />
```

## When to use

- For a few headline figures side by side, such as at the top of a team's page, in a Grid.
- For many figures to compare, use Data table or Standings table.

## Anatomy

A Card holding the label in `label.md` and `color.text.muted`, the figure in `heading.xl` with tabular figures, the detail in `body.sm`, and the change in `label.sm`.

## Variants and states

- **change.tone:** `positive` in `color.text.success`, `negative` in `color.text.danger`, `neutral` (default) muted. Choose the tone by what is good: a rank going from 5th to 3rd is positive.
- **Pressable:** with `href` the tile is one link, with `onPress` one button, as Card is.
- Format the figure with Squilp's helpers, such as `formatRecord` and `formatSetRatio`, and pass their `label` as `valueLabel`.

## Platform notes

- **Web and iOS and Android:** the same Card.
- **Figma:** a Stat tile component set, tones neutral, positive and negative, on its page in the Squilp Figma library, on Card's surface.
- Screenshots come with the Beta release.

## Accessibility

- **Announced:** the label and figure together, then the detail and the change, such as "Matches won: 9, of 12 played, up 3 since last week".
- The change is written with its sign, so it never relies on color.
- **Test record:** tested on 2026-12-16 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android. macOS VoiceOver is not tested yet (0024).

## Tokens

Card's tokens, `color.text.default`, `color.text.muted`, `color.text.success`, `color.text.danger`, `space.stack.xs`, and the `label.md`, `heading.xl`, `body.sm` and `label.sm` text styles.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `label` | string | required | What the figure counts |
| `value` | string or number | required | The figure, formatted |
| `valueLabel` | string | none | What a screen reader says for the figure |
| `detail` | string | none | A line under the figure |
| `change` | `{ text, label?, tone? }` | none | How the figure has moved |
| `href` | string | none | Makes the tile one link |
| `onPress` | function | none | Makes the tile one button, without `href` |

## Changelog

- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its Figma component and Code Connect template.
- First version, at Alpha.
