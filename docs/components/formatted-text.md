# Formatted text

## Overview

Formatted text shows text that people format with Markdown, such as a tournament's description, in Squilp's text styles (Squilp's 0150). Formatted text field writes it. Both are promotion candidates: nothing in them is volleyball's own.

## When to use

- For text that a tournament's admins write, with headings, lists and links.
- For text that VolleyXP writes itself, use Squilp's Text and Heading.

## What it draws

- Paragraphs, **bold**, _italics_, headings, bullet and numbered lists, quotes and links.
- **Headings** start one level under the section's own heading: `#` is `headingLevel`, 3 by default, and nothing goes past 6. They are all `heading-xs`, so they stay smaller than the section's heading.
- **Links** use Squilp's Link. A link to another site opens in a new tab and says so.
- **Left out:** raw HTML is never drawn, addresses that could run code are dropped, and anything else, such as a table, shows as its text. **Images** show as their description until images have a decision on where they are stored.

## Platform notes

- **Web** only for now. Phones show formatted text later, with a decision on a renderer.
- It renders with `react-markdown`, with no plugins.
- **Figma:** not yet; it comes with Beta.

## Accessibility

- Headings, lists, quotes and links are real ones, so screen readers can move by them.
- **Not tested yet** with screen readers. The steps are in [Screen reader tests](../screen-reader-tests.md).

## Tokens

The text styles of Squilp's Text, Heading and Link; `space.stack.sm` between blocks, `space.inline.lg` for list indents, `border.width.thick` and `color.border.default` for a quote's line. Bold is the browser's own `strong`.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `children` | string | required | The text, in Markdown |
| `headingLevel` | 2 to 6 | `3` | The level of its top headings, one under the section's |

## Changelog

- First version, at Alpha.
