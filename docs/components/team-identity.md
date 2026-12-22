# Team identity

## Overview

Team identity shows a team's crest and name, with an optional line under it such as the seed or the division (0125). It lives in VolleyXP's product layer, built from Squilp's Avatar. Status: Beta on web, iOS and Android.

```tsx
import { TeamIdentity } from '@volleyxp/react'; // or '@volleyxp/react-native'

<TeamIdentity name="Net Gains VC" crest="/crests/net-gains.png" detail="Seed 3 · Open division" href="/teams/net-gains" />
```

## When to use

- Wherever a team is named on its own: a standings row, a schedule, a match's details, a team's page.
- Inside a Match card, teams stay plain names, so the card stays narrow.

## Anatomy

A square Avatar as the crest, showing the team's initials when there is no image, then the name in a label style over the detail in `color.text.muted`. Both end in an ellipsis when there is no room.

## Variants and states

- **size:** `sm` (crest `size.control.sm`, name `label.sm`, detail `caption`), `md` (default; `label.md` and `body.sm`) or `lg` (`label.lg` and `body.sm`).
- **Pressable:** with `href` it is one link, with `onPress` one button. On the web the name underlines on hover; on iOS and Android it tints when pressed.

## Platform notes

- **Web:** a `span`, `a` or `button`, inline, so it sits in text, a table cell or a list row.
- **iOS and Android:** a row of the crest and the name; a pressable one opens `href` with the system.
- **Figma:** a Team identity component set, sizes sm, md and lg, on its page in the Squilp Figma library, built from the library's Avatar (0130).
- Screenshots come with the Beta release.

## Accessibility

- **Role:** the crest is hidden from screen readers, because the name is beside it. A pressable one is a link or a button holding the name and detail.
- **Keyboard:** Tab reaches a pressable one; Enter follows the link or presses the button, and Space presses a button.
- **Test record:** tested on 2026-12-16 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android. macOS VoiceOver is not tested yet (0024).

## Tokens

`color.text.default`, `color.text.muted`, `color.border.focus`, `color.background.subtle.pressed`, `border.width.thick`, `radius.control`, `space.inline.sm`, `space.inline.md`, Avatar's tokens, and the `label.sm`, `label.md`, `label.lg`, `caption` and `body.sm` text styles.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `name` | string | required | The team's name |
| `crest` | string | none | The crest's address; without it, the initials |
| `detail` | string | none | A line under the name |
| `size` | `sm`, `md`, `lg` | `md` | |
| `href` | string | none | Makes it one link |
| `onPress` | function | none | Makes it one button, without `href` |

## Changelog

- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its Figma component and Code Connect template.
- First version, at Alpha.
