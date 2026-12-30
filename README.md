# VolleyXP

Volleyball tournaments: create, register, schedule, score and follow. The web app, the scorekeeper app and the components they share. It is built on [Squilp](https://github.com/StillXP/squilp), from npm.

## What is here

| Path | What it holds |
| --- | --- |
| `packages/app` | The web app: Next.js, tRPC, Prisma and Better Auth. Its screens are built from Squilp and `@volleyxp/react` |
| `packages/core` | `@volleyxp/core`: the bracket model, schedules, standings and the shared props |
| `packages/react`, `packages/react-native` | `@volleyxp/react` and `@volleyxp/react-native`: the bracket, match details, standings, schedule, team identity, stat tile and filter bar, built only from Squilp |
| `apps/scorekeeper` | The Expo app for entering scores offline |
| `apps/storybook`, `apps/storybook-native` | The stories of the two component packages |
| `docs/components` | How to use each component, and when not to |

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

## Sample tournaments

With the web app running, this adds eleven tournaments that are live, coming up or over, from 7 teams to a 32-team bracket, run by a sample organizer. Dates follow today's.

```sh
pnpm mock               # add them to http://localhost:3000
pnpm mock --remove      # take them away again
```

Sign in as `mock-organizer@example.com`, password `mock-organizer-1`, to see them as their organizer. Any site that isn't on your computer needs `VOLLEYXP_URL`, an account of your own in `MOCK_EMAIL` and `MOCK_PASSWORD`, and `--yes`. Only tournaments the script made are removed.

## With a local Squilp

While a change needs Squilp work that is not on npm yet, use a Squilp clone beside this one, at `../squilp` or wherever `SQUILP_PATH` says (Squilp's 0151):

```sh
(cd ../squilp && pnpm install && pnpm build)
pnpm squilp:local       # @squilp packages now come from the clone
pnpm squilp:status
pnpm squilp:npm         # back to npm, as the lockfile has them
```

After a Squilp change, rebuild it there (`pnpm build`, or `pnpm exec turbo watch build`) and restart Storybook or Metro. Neither the lockfile nor any `package.json` changes, so nothing local is committed. CI and Vercel use npm, so a pull request that needs new Squilp code merges once Squilp has released it. Type checks can differ in local mode, as Squilp brings its own copy of React's types: the npm one is the check that counts.

Numbers such as 0084 in the component code are [Squilp's decision records](https://github.com/StillXP/squilp/tree/main/decisions): the components were built there first (0137).
