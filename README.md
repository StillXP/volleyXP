# VolleyXP

Volleyball tournaments: create, register, schedule, score and follow. The web app, the scorekeeper app and the components they share. It is built on [Squilp](https://github.com/StillXP/squilp), from npm.

## What is here

| Path | What it holds |
| --- | --- |
| `packages/app` | The web app: Next.js, tRPC, Prisma and Better Auth. Mostly still on Lock In; the [migration guide](https://squilp.vercel.app/volleyxp/migration-guide/) says how it moves to Squilp |
| `packages/bracket` | The Lock In bracket, which only the bracket generator (`src/App.tsx`) still uses, until it is redesigned |
| `packages/core` | `@volleyxp/core`: the bracket model, schedules, standings and the shared props |
| `packages/react`, `packages/react-native` | `@volleyxp/react` and `@volleyxp/react-native`: the bracket, match details, standings, schedule, team identity, stat tile and filter bar, built only from Squilp |
| `apps/scorekeeper` | The Expo app for entering scores offline |
| `apps/storybook`, `apps/storybook-native` | The stories of the two component packages |
| `docs/components` | How to use each component, and when not to |
| `vendor` | Built copies of Lock In, until the web app no longer needs it |

## Run it

Needs Node 24 and pnpm (`npm install --global pnpm`).

```sh
pnpm install
pnpm dev                # the web app; needs .env, see .env.example
pnpm storybook:ui       # the Squilp-based components
pnpm storybook:native   # the same on iOS and Android, in Expo Go
pnpm type-check && pnpm lint && pnpm test
```

The first `pnpm test` needs Chromium for the stories: `pnpm --filter @volleyxp/storybook exec playwright install chromium`.

Numbers such as 0084 in the component code are [Squilp's decision records](https://github.com/StillXP/squilp/tree/main/decisions): the components were built there first (0137).
