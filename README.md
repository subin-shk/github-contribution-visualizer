# github-contribution-visualizer

<p align="center">
  <a href="https://subin-shk.github.io/github-contribution-visualizer/"><img src="examples/first-snow.svg" alt="An animated mountain range of a year of GitHub contributions with snow falling (demo data)" width="100%" /></a>
</p>

<p align="center"><b>Your GitHub contributions as animated mountains, an isometric city or a clean line graph, right in your profile README.</b></p>

<p align="center">
  <a href="https://subin-shk.github.io/github-contribution-visualizer/"><b>✨ See yours in 5 seconds →</b></a>
  &nbsp;·&nbsp; <a href="#use-the-action">Add it to your README</a>
  &nbsp;·&nbsp; <a href="https://github.com/marketplace/actions/contribution-visualizer">GitHub Marketplace</a>
</p>

<p align="center">
  <a href="https://github.com/subin-shk/github-contribution-visualizer/actions/workflows/ci.yml"><img src="https://github.com/subin-shk/github-contribution-visualizer/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/subin-shk/github-contribution-visualizer/releases"><img src="https://img.shields.io/github/v/release/subin-shk/github-contribution-visualizer?sort=semver" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/subin-shk/github-contribution-visualizer" alt="MIT license" /></a>
</p>

### Set it up in 3 steps

1. **Design it.** Open the [live site](https://subin-shk.github.io/github-contribution-visualizer/), type your username and pick a style. Your real graph previews instantly; no sign-in.
2. **Add the workflow.** Copy the generated workflow into `.github/workflows/contribution-visualizer.yml` in your profile repository (`<you>/<you>`) and run it once from the **Actions** tab. It uses GitHub's built-in token; no secrets to set up.
3. **Show it.** Put `![My contributions](./contribution-world.svg)` in your README. The image refreshes every few hours.

![Grid City example (demo data)](examples/grid-city.svg)

| Seasons | Scenic looks |
| --- | --- |
| ![Maple Avenue: the city with autumn leaves (demo data)](examples/maple-avenue.svg) | ![Aurora Peaks example (demo data)](examples/aurora-peaks.svg) |
| ![Classic Graph example (demo data)](examples/classic-graph.svg) | ![Neon District example (demo data)](examples/neon-district.svg) |

### Styles and looks

Mountains and City come in two looks (URL key `look`):

- **Modern** (default, `look=modern`): a card with a `~/login · style` header, four stats (contributions, busiest day, active days, longest streak), a caption that says how to read the picture, and a legend.
  - **Mountains**: each day is a peak whose summit sits at its count on the y-axis; the back ridge is the 4-week average (7-day for 30 days), snow covers everything above 60% of the scale, and a flag marks the busiest day.
  - **City**: GitHub's weeks × weekdays grid as an isometric district (30 days become one row). Each active day is a tower colored and sized by its count; the tallest is pinned and labeled, and a height ruler beside the district reads tower heights as contribution counts.
  - Old `look=blueprint` URLs map to `modern`.
- **Scenic** (`look=scenic`): the illustrated versions: layered ranges with forests and glow, or a city of houses, towers, parks, street lamps and a skyline.

**Animation** (`anim`, on by default, both looks): twinkling stars, a breathing moon glow and a few flickering windows; the modern look adds a waving flag and a pulsing pin, the scenic look drifting clouds. It is plain CSS inside the SVG, so it plays in GitHub READMEs, and it stops for viewers whose system asks for reduced motion. `anim=0` gives a still image.

**Seasons** (`season`, off by default, mountains and city): weather drifts across the scene. `winter` brings falling snow, `spring` drifting petals, `summer` fireflies (sunlit motes by day) and `autumn` falling leaves. `season=auto` follows the month of your latest contribution, so it starts snowing on your profile in December; add `hemi=south` if your winter is in June. It animates with the rest of the image and stays still with `anim=0` or for reduced-motion viewers.

**Graph** has one design: a line/area chart of daily counts with a true linear y-axis. Defaults to the last 30 days with day-of-month labels; the curve is monotone, so it never dips below zero between points. URL keys: `curve` (0–100 smoothing), `points`, `area`.

_Examples are rendered from labeled demo data (`npm run examples`)._

## Use the Action

Add `.github/workflows/contribution-visualizer.yml` to your profile repository (`<you>/<you>`), run it once from the **Actions** tab, then put `![My contributions](./contribution-world.svg)` in your README. The easiest way to get the `options` string is to design your image on the [live site](https://subin-shk.github.io/github-contribution-visualizer/) and copy the workflow it generates.

```yaml
name: Contribution Visualizer

on:
  schedule:
    - cron: '17 */6 * * *'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  render:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Render contribution graph
        uses: subin-shk/github-contribution-visualizer@v1
        with:
          username: ${{ github.repository_owner }}
          options: 'style=mountains&range=30d'

      - name: Commit image
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add contribution-world.svg
          git diff --staged --quiet || (git commit -m "Update contribution graph" && git push)
```

| Input | Default | Description |
| --- | --- | --- |
| `username` | required | GitHub login whose contributions are rendered. |
| `options` | `''` | Settings as a query string, e.g. `style=city&theme=night` or `style=graph&range=30d`. |
| `output` | `contribution-world.svg` | Path of the SVG to write. |
| `token` | `${{ github.token }}` | Token for the GitHub API. The default is enough for public contributions. |

## Quick start

```bash
npm install
cp .env.example .env.local   # optional: GITHUB_TOKEN for live previews
npm run dev                  # http://localhost:3000
```

Requires Node.js **22.18+** (the CLI and GitHub Action run TypeScript directly via Node's built-in type stripping).

### Two ways to run it

- **Design-only (no token, recommended for public sites).** Leave `GITHUB_TOKEN` unset. The site starts on **clearly labeled demo data** (every demo image is stamped `DEMO DATA · not real GitHub activity`). When someone enters a username, the browser previews that account's public contribution calendar through the open, CORS-enabled [github-contributions-api](https://github-contributions-api.jogruber.de) (only the username is sent; see `src/lib/contributions/public-api.ts`), and they copy a GitHub Actions workflow. The workflow runs in their own repository with the token GitHub gives every run and commits their real image there. Your site needs no API access and has no rate limit to manage. Generated workflows use this repository's action (`subin-shk/github-contribution-visualizer@v1`); set `NEXT_PUBLIC_ACTION_REPO` only if you publish your own fork.
- **Live (with `GITHUB_TOKEN`).** The site also previews real data and offers a hosted image URL (`/api/world`). Every lookup and uncached README view spends your token's rate limit (about 5,000 requests per hour).

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | optional, server only | Enables live previews and hosted image URLs. Leave unset for design-only mode. Calls the GitHub GraphQL API. A fine-grained token with **no permissions** (or a classic token with no scopes) can read public contribution calendars. Never prefix it with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SITE_URL` | optional | Public origin used in README image URLs. Defaults to the browser's origin. |
| `NEXT_PUBLIC_ACTION_REPO` | optional | `owner/repo` whose `action.yml` generated workflows use. Defaults to `subin-shk/github-contribution-visualizer`. |

### Deploying to GitHub Pages

`.github/workflows/pages.yml` publishes the site to https://subin-shk.github.io/github-contribution-visualizer/ on every push to `main`. Pages only serves static files, so that build sets `STATIC_EXPORT=1` (static export served from `/<repo-name>`), leaves out the `/api` routes and runs in design-only mode: visitors preview their real public calendar in the browser and copy the GitHub Actions workflow, which renders their image in their own repository. Hosted image URLs (`/api/world`) need a server deployment (e.g. Vercel) with `GITHUB_TOKEN`.

To publish a fork: **Settings → Pages → Source: GitHub Actions**, then push to `main`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js app |
| `npm run lint` | ESLint (`eslint-config-next`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suite (158 tests) |
| `npm run check` | lint + typecheck + tests |
| `npm run generate -- --user <login> --options "<query>" --out file.svg` | Render an SVG from the CLI (`--demo` for sample data) |
| `npm run examples` | Re-render `examples/*.svg` |

> `npm test` goes through `scripts/test.mjs`, which starts Vitest from the real-cased project path. On Windows, a working directory with a lowercase drive letter (`d:\…`) otherwise makes Vitest load twice and fail with "failed to find the runner".

## How it works

```
GitHub GraphQL ──► contributions/github.ts ──► normalize.ts (continuous days, zeros kept, gaps flagged)
                                                     │
config/schema.ts (one validated config, URL codec) ──┤
theme/timezone.ts + mode.ts (IANA zones, DST, auto) ─┤
                                                     ▼
                              render/index.ts ── frame.ts (sky, sun/moon, title, demo stamp)
                                   ├── card.ts (modern header, stats, legend, animation)
                                   ├── mountains.ts · mountains-modern.ts
                                   ├── city.ts · city-modern.ts
                                   └── graph.ts
                                                     ▼
            one SVG string ─► preview <img> · SVG/PNG download · /api/world · CLI · GitHub Action
```

- **Data**: `User.contributionsCollection.contributionCalendar` from the [GitHub GraphQL API](https://docs.github.com/en/graphql/reference/objects#contributioncalendar), the source of the profile graph. One query fetches the last 365 days; the 30-day view is a slice of the same data, so switching range or style never refetches. Results are cached in memory for 10 minutes, and concurrent requests for the same user are deduplicated.
- **Errors**: invalid usernames (400), unknown users (404), missing token (503 `NOT_CONFIGURED`), bad token, rate limits (429 + `Retry-After`), upstream and network failures each get a distinct code and message. On failure the UI keeps showing the previous data and says what failed.
- **Mapping**: `render/scale.ts` maps counts to intensity (`linear`, `sqrt` or `log`). Mountains: zero days sit on the valley floor, any activity rises at least 12% of the plot, and the busiest day reaches full height. Each day is a rounded cone whose apex is exactly at its mapped height; the ridge is the envelope of all cones. City: zero days are empty lots or parks, and active days are buildings from 0.35 lot units up to the configured maximum, laid out in GitHub's weeks × weekdays calendar. The modern looks color by each day's share of the busiest day; the modern ridge is a lightly smoothed daily series normalized so the busiest day reaches the top. Graph: always linear, with the axis top rounded up to a nice number at or above the busiest day.
- **Safety**: renderers build markup only through `render/svg.ts`. It escapes all text and attribute values, rejects event-handler attributes, external `href`s and dangerous tags (`script`, `foreignObject`, `image`, `a`), and formats every number, so `NaN` can't leak. `/api/world` responds with `Content-Security-Policy: default-src 'none'; sandbox`. URL parameters are whitelisted and clamped.

## Publishing to a README

### Option A: hosted image URL (recommended)

Deploy the app with `GITHUB_TOKEN` set (Vercel works out of the box: import the repo, add the env var). The Export panel then gives you Markdown such as:

```md
![octocat's GitHub contributions as a city](https://your-deployment.example/api/world?user=octocat&style=city&theme=night)
```

The URL encodes every non-default setting, so it reproduces exactly what you designed, with fresh data. Images are cached for up to an hour (`Cache-Control: max-age=3600`). If rendering fails, the endpoint returns a readable SVG error card with HTTP 200, so GitHub shows a message instead of a broken image; the real error is in the `X-Contribution-World-Error` header.

When the site runs on `localhost` or a private address, the Export panel **says the URL won't work on GitHub** rather than handing you a dead link.

### Option B: GitHub Actions (no hosting needed)

This repository is also a composite GitHub Action (`action.yml`). The Export panel generates a workflow for your profile repository that renders `contribution-world.svg` on a schedule and commits it; your README then references `./contribution-world.svg`. It uses the workflow's built-in token, so you don't need a personal token. The workflow step is `uses: subin-shk/github-contribution-visualizer@v1` (the `v1` tag moves with compatible releases); forks can point it elsewhere with `NEXT_PUBLIC_ACTION_REPO`.

| | Hosted URL | GitHub Actions |
| --- | --- | --- |
| Needs a server | yes | no |
| Freshness | on request (≤ 1 h cache + GitHub's image proxy) | on schedule (GitHub may delay runs; pauses after 60 days of repo inactivity) |
| Token | yours, on the server | workflow's built-in token |
| Auto day/night | at request time | hourly runs |

### Day, night and Auto in READMEs

A README image **cannot run JavaScript or read the viewer's clock or time zone**. So:

- **Auto** is decided when the image is rendered, in the time zone **you** configure (e.g. `Asia/Kathmandu`), using the Intl / IANA database (DST included). The hosted endpoint caps its cache lifetime at the next day/night switch, but GitHub's camo proxy can hold a copy a little longer, so expect the switch within roughly an hour, not to the minute. With Actions, it changes on the next hourly run.
- To follow **each viewer's GitHub light/dark setting** instead, tick "Match each viewer's GitHub theme" in Export. It emits a `<picture>` with Day and Night images, which GitHub supports.

The live website preview always follows the real clock (re-checked every 30 s) and can preview any hour.

## Project layout

```
src/lib/contributions/  data provider, normalization, demo data, errors, cache
src/lib/config/         WorldConfig schema + URL codec, palettes, gallery presets
src/lib/theme/          time zones, day/night resolution, color tokens
src/lib/render/         svg builder, scales, frame, card, mountains, city, graph, entry point
src/lib/export/         Markdown/URL/<picture> builders, workflow YAML
src/lib/state/          generator reducer + persistence (settings only, never data)
src/app/api/            /api/contributions, /api/world (SVG), /api/status
src/components/         UI (Generator, Preview, ControlPanel, ExportPanel, …)
scripts/                generate.ts (CLI/Action), render-examples.ts, test.mjs
tests/                  Vitest suites
```

## Contributing

Ideas, new looks and fixes are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md) and the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE)
