# Site header

## Overview

Site header is the bar across the top of VolleyXP's website: its name, the main places, and Sign in or the account (0158). It lives in VolleyXP's product layer. Status: Alpha, on the web only.

```tsx
import { SiteHeader } from '@volleyxp/react';

<SiteHeader
  places={[{ key: 'tournaments', label: 'Tournaments', href: '/' }]}
  value="tournaments"
  account={{
    name: 'Dana Whitfield',
    items: [
      { key: 'tournaments', label: 'Your tournaments', href: '/dashboard' },
      { key: 'sign-out', label: 'Sign out', onPress: signOut },
    ],
  }}
  signInHref="/sign-in"
  onNavigate={router.push}
/>
```

## When to use

- Once, at the top of every page on a wide screen, and of the main places on a phone.
- Inside a tournament on a phone, use Squilp's Top app bar in its place.
- For the sections of one tournament or event, use Squilp's Side navigation.

## Anatomy

The name in `heading.lg`, a link to the home page. The places in `label.md`, as tall as the header. Sign in, or a square Avatar that opens the account's Menu.

## Variants and states

- **value:** the current place has `color.text.accent` and a line under it. Leave it out on pages that belong to no place.
- **account:** with it, the Avatar shows; without it, Sign in. **accountLoading** shows neither, so Sign in doesn't flash for people who are signed in.
- **Under 640 px** a menu button opens the places in a Sheet from the side.
- Figma also draws notifications and settings. They join when the site has those pages.

## Accessibility

- The places are links in a navigation landmark named Main, and the current one is announced as the current page.
- The current place has a line as well as a color. In forced colors the line is Highlight.
- The Avatar's button is named "Your account" with the person's name, and opens a Menu: arrow keys move in it, and Escape closes it.
- Squilp's Menu opens only from a Squilp button, so an Icon button with its icon hidden lies over the Avatar.
- **Test record:** keyboard and automated checks only so far. Not yet tested with a screen reader.

## Tokens

`color.background.page`, `color.border.default`, `color.border.accent`, `color.border.strong`, `color.text.default`, `color.text.muted`, `color.text.accent`, `space.16`, `space.inline.sm`, `space.inline.lg`, `space.inset.sm`, `space.inset.md`, `space.inset.lg`, `size.control.sm` and `radius.control`.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `places` | `{ key, label, href }[]` | required | The main places, in order |
| `value` | string | none | The key of the current place |
| `account` | `{ name, image?, items }` | none | Who is signed in, and what their menu has. Each item is a Squilp Menu item |
| `accountLoading` | boolean | `false` | Hides Sign in and the account until it is known which to show |
| `signInHref` | string | required | Where Sign in goes |
| `onNavigate` | `(href) => void` | none | Called in place of following a link, for the app's own routing |

## Changelog

- The Avatar opens a menu: `account.items` replaces `account.href`.
- First version, at Alpha.
