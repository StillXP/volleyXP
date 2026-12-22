# Filter bar

## Overview

Filter bar holds the filters for a list: Selects for season, division or team, an optional search, the active filters as removable tags, and the result count, spoken when it changes (0129). The app does the filtering. It lives in VolleyXP's product layer and is a candidate for core. Status: Beta on web, iOS and Android.

```tsx
import { FilterBar } from '@volleyxp/react'; // or '@volleyxp/react-native'

const [values, setValues] = useState<Record<string, string>>({});
const [query, setQuery] = useState('');

<FilterBar
  filters={[
    { key: 'season', label: 'Season', allLabel: 'All seasons', options: [{ value: '2027', label: '2027' }] },
    { key: 'division', label: 'Division', allLabel: 'All divisions', options: [{ value: 'open', label: 'Open' }] },
  ]}
  values={values}
  onValuesChange={setValues}
  searchLabel="Search teams"
  query={query}
  onQueryChange={setQuery}
  resultCount={teams.length}
  resultText={(count) => (count === 1 ? '1 team' : `${count} teams`)}
/>
```

## When to use

- Above a list, a Schedule list or a Standings table that people narrow by season, division or team.
- For one search alone, use Search field.

## Anatomy

The search and a Select for each filter, then the active filters as removable Tags with Clear filters, then the result count in `body.sm` and `color.text.muted`.

## Variants and states

- **All:** each Select's first choice turns its filter off; name it with `allLabel`, such as "All seasons". A filter that is off reports `""`.
- **Active filters:** each shows as a tag, "Season: 2027", whose remove button turns it off. Clear filters turns them all off. The search stays.
- **Count:** pass `resultCount` after filtering, and `resultText` for its words.

## Platform notes

- **Web:** the search and the Selects share a row that wraps.
- **iOS and Android:** they stack; each Select opens its choices in a sheet.
- **Figma:** a Filter bar component set, layout row or stacked, on its page in the Squilp Figma library, built from the library's Search field, Select, Tag and Button (0130).
- Screenshots come with the Beta release.

## Accessibility

- **Role:** each filter is a Select with its label; the tags are a group named "Active filters", each with a remove button named by it, such as "Remove Season: 2027".
- **Announced:** the result count, politely, when it changes.
- **Test record:** tested on 2026-12-16 by StillXP with VoiceOver and Safari on iOS and NVDA with Chrome on the web, VoiceOver on iOS, and TalkBack and Accessibility Scanner on Android. macOS VoiceOver is not tested yet (0024).

## Tokens

Select's, Search field's, Tag's and Button's tokens, `color.text.muted`, `size.overlay.sm`, `space.stack.sm`, `space.inline.sm`, `space.inline.md`, and the `body.sm` text style.

## API

| Prop | Values | Default | Notes |
| --- | --- | --- | --- |
| `filters` | `{ key, label, options, allLabel? }[]` | required | One Select each |
| `values`, `defaultValues`, `onValuesChange` | `Record<string, string>` | `{}` | `""` or no entry is all |
| `searchLabel` | string | none | Shows the search |
| `query`, `defaultQuery`, `onQueryChange` | string | `""` | The search text |
| `resultCount` | number | none | Shown and spoken |
| `resultText` | `(count) => string` | "n results" | |

## Changelog

- At Beta, after screen reader, keyboard and text scaling tests on web, iOS and Android, with its Figma component and Code Connect template.
- First version, at Alpha.
