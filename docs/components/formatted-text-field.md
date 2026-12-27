# Formatted text field

## Overview

Formatted text field is where a tournament's admins write its description, in Markdown (Squilp's 0150). It is Squilp's Text area with a toolbar, in Write and Preview tabs. Formatted text shows what it writes.

## When to use

- For text people format: a tournament's description, rules or notes.
- For plain text, use Squilp's Text area.

## Anatomy

Write and Preview tabs. Write holds the toolbar, a Button group named "Formatting" with small tertiary Icon buttons, Bold, Italic, Heading, List and Link, each in a Tooltip (Squilp's 0152), over the Text area. Preview shows the text as Formatted text, framed like the field.

## Behavior

- **Bold and Italic** wrap the selection, without the spaces a double-click takes with a word, or unwrap it when it is wrapped. With nothing selected, they insert words to type over.
- **Heading and List** start each selected line, or stop when every line has one.
- **Link** wraps the selection as a link and selects the address to type, or inserts words to type over.
- **Shortcuts:** Ctrl or ⌘ with B, I and K do the same as Bold, Italic and Link. Their tooltips show them, such as "Bold (Ctrl+B)", or "Bold (⌘B)" on Apple devices (0153).
- Each change returns focus to the field with the new text selected, and goes through the browser's own editing, so Undo takes it back.
- Up to 5,000 characters, with Text area's count. A format that would pass the limit does nothing.

## Platform notes

- **Web** only for now.
- It reaches the selection through Text area's `ref` (Squilp's 0149).
- **Figma:** not yet; it comes with Beta.

## Accessibility

- The toolbar's icon buttons are named in words, and their tooltips add the shortcut. The field keeps Text area's label, count and error, and its help when a page gives one.
- **Not tested yet** with screen readers. The steps are in [Screen reader tests](../screen-reader-tests.md).

## Tokens

Squilp's Tabs, Button group, Icon button, Tooltip and Text area; for the preview, `border.width.thin`, `color.border.default`, `radius.control` and `space.inset.md`.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `label` | string | required | The field's name |
| `value` | string | none | The text, when the parent controls it |
| `defaultValue` | string | `""` | The first text, when the field keeps its own |
| `onValueChange` | function | none | Called with the new text, typed or from the toolbar |
| `onBlur` | function | none | When the field loses focus |
| `description` | string | none | Help under the label |
| `error` | string | none | What is wrong and how to fix it |
| `rows` | number | `6` | Lines when empty |
| `maxLength` | number | `5000` | The most characters |
| `required` | boolean | `false` | |
| `disabled` | boolean | `false` | Turns off the field and its toolbar |
| `headingLevel` | 2 to 6 | `3` | The preview's top heading level |

## Changelog

- First version, at Alpha.
