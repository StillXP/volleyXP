# Components

VolleyXP's product layer, built only from [Squilp](https://squilp.vercel.app) components and tokens. Each is in `@volleyxp/react` and `@volleyxp/react-native`, with the same props. Numbers such as 0084 are [Squilp's decision records](https://github.com/StillXP/squilp/tree/main/decisions).

| Component | What it is |
| --- | --- |
| [Bracket](bracket.md) | A tournament bracket, single or double elimination, that people can move through by keyboard and read on a phone. |
| [Filter bar](filter-bar.md) | Filters for season, division and team, with a search and a result count. |
| [Formatted text](formatted-text.md) | Text that people format with Markdown, such as a tournament's description. |
| [Formatted text field](formatted-text-field.md) | Where a tournament's admins write its description, with a formatting toolbar and a preview. |
| [Pool sheet](pool-sheet.md) | Every team's result against every other team in a pool, as on a paper pool sheet. |
| [Schedule list](schedule-list.md) | Matches grouped by day, court or round. |
| [Site header](site-header.md) | The bar across the top of the website: VolleyXP's name, its main places and the account. Web only. |
| [Standings table](standings-table.md) | A pool's standings, with the teams that reach the playoffs marked. |
| [Stat tile](stat-tile.md) | One figure with its label, such as a team's matches won. |
| [Team identity](team-identity.md) | A team's crest and name, as every VolleyXP page shows it. |

## Code Connect

Dev Mode shows these components' code from `packages/react/figma`. They publish to the Squilp Figma library, the one library Figma allows Code Connect for, beside Squilp's own templates: publishing from either repo leaves the other's in place.

After changing a template or a prop it names, set `FIGMA_ACCESS_TOKEN` and `SQUILP_LIBRARY_KEY` in the root `.env` and run `pnpm --filter @volleyxp/react figma:connect`.
