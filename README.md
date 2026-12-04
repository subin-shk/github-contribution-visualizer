# Readme Contribution Graph Visualizer

**An animated GitHub contribution graph for your profile README: your commits as a mountain range, an isometric 3D city or a line chart.**

<p align="center">
  <a href="https://subin-shk.github.io/github-contribution-visualizer/"><img src="examples/first-snow.svg" alt="Animated GitHub contribution graph drawn as a snowy mountain range, with stats for total contributions, busiest day, active days and longest streak (demo data)" width="100%" /></a>
</p>

<p align="center">
  <a href="https://subin-shk.github.io/github-contribution-visualizer/"><b>✨ Preview your GitHub contributions in 5 seconds →</b></a>
  &nbsp;·&nbsp; <a href="#add-it-to-your-github-profile-readme">Add it to your README</a>
  &nbsp;·&nbsp; <a href="https://github.com/marketplace/actions/contribution-visualizer">GitHub Marketplace</a>
</p>

<p align="center">
  <a href="https://github.com/marketplace/actions/contribution-visualizer"><img src="https://img.shields.io/badge/Marketplace-Contribution%20Visualizer-2ea44f?logo=github" alt="GitHub Marketplace: Contribution Visualizer" /></a>
  <a href="https://github.com/subin-shk/github-contribution-visualizer/releases"><img src="https://img.shields.io/github/v/release/subin-shk/github-contribution-visualizer?sort=semver" alt="Latest release" /></a>
  <a href="https://github.com/subin-shk/github-contribution-visualizer/actions/workflows/ci.yml"><img src="https://github.com/subin-shk/github-contribution-visualizer/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/subin-shk/github-contribution-visualizer" alt="MIT license" /></a>
</p>

GitHub Contribution Visualizer turns the green squares of your GitHub contribution calendar into an **animated SVG** you can show on your **GitHub profile README**. It's a free, open-source **GitHub Action**: it runs in your own repository with the built-in token, renders your real contribution data on a schedule and commits the image, so there's no personal access token, no server and no sign-up.

## Features

- **Three contribution graph styles:** a **mountain range** (each day is a peak), an **isometric city** (each day is a tower) or a clean **line chart**.
- **GitHub stats at a glance:** total contributions, busiest day, active days and longest streak, plus a count scale so you can read every day's commits off the picture.
- **Animated SVG that plays on GitHub:** twinkling stars, a waving flag, flickering windows. Pure CSS inside the SVG, so it works in READMEs, and it stays still for viewers who prefer reduced motion.
- **Seasons:** falling snow in winter, drifting petals in spring, fireflies in summer and falling leaves in autumn, following the calendar automatically.
- **Dark and light mode:** day, night or automatic themes, day and night images that can follow each viewer's GitHub theme, six color palettes and a custom accent color.
- **Last 30 days or the full year**, at any size from 400 to 1600 px wide.
- **Zero setup secrets:** the workflow uses GitHub's built-in `GITHUB_TOKEN`; the [online designer](https://subin-shk.github.io/github-contribution-visualizer/) previews any public profile without signing in.

## Examples

| Mountain range | Isometric city |
| --- | --- |
| ![GitHub contribution graph as a modern mountain range card with stats (demo data)](examples/summit-card.svg) | ![GitHub contribution graph as an isometric 3D city at night, one tower per day (demo data)](examples/grid-city.svg) |
| ![Scenic mountain range contribution graph with glowing ridgelines and snowcaps (demo data)](examples/aurora-peaks.svg) | ![Last 30 days of GitHub contributions as a sunny city street with autumn leaves (demo data)](examples/maple-avenue.svg) |
| ![Neon synthwave city skyline built from GitHub contributions (demo data)](examples/neon-district.svg) | ![GitHub contributions line chart for the last 30 days (demo data)](examples/classic-graph.svg) |

_All examples are rendered from labeled demo data. [Try it with your own username →](https://subin-shk.github.io/github-contribution-visualizer/)_

## Add it to your GitHub profile README

1. **Design it.** Open the [designer](https://subin-shk.github.io/github-contribution-visualizer/), type your GitHub username and pick a style. Your real contribution graph previews instantly.
2. **Add the workflow.** Copy the generated workflow into `.github/workflows/contribution-visualizer.yml` in your profile repository (the one named after your username, `<you>/<you>`). Run it once from the **Actions** tab.
3. **Show it.** Add the image to your `README.md`:

   ```md
   ![My GitHub contributions](./contribution-world.svg)
   ```

The image updates itself every few hours.

### GitHub Action workflow

If you'd rather write the workflow by hand, this is all it takes:

```yaml
name: Contribution Visualizer

on:
  schedule:
    - cron: '17 */6 * * *' # every 6 hours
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
          options: 'style=mountains&range=30d&season=auto'

      - name: Commit image
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add contribution-world.svg
          git diff --staged --quiet || (git commit -m "Update contribution graph" && git push)
```

| Input | Default | Description |
| --- | --- | --- |
| `username` | required | GitHub username whose contributions are rendered. |
| `options` | `''` | Settings as a query string, e.g. `style=city&theme=night`. See [customization options](#customization-options). |
| `output` | `contribution-world.svg` | Path of the SVG file to write. |
| `token` | `${{ github.token }}` | Token for the GitHub API. The default is enough. |

`@v1` always points to the latest compatible 1.x release, so you get fixes and new styles without editing your workflow.

## Customization options

Every setting is a key in the `options` string (and in the designer's URL). Only non-default values are needed.

| Option | Values (default first) | What it does |
| --- | --- | --- |
| `style` | `mountains`, `city`, `graph` | Visualization style. |
| `look` | `modern`, `scenic` | Mountains and city: a stats card, or an illustrated landscape. |
| `range` | `1y`, `30d` | The last year or the last 30 days. |
| `theme` | `night`, `day`, `auto` | `auto` switches at `day`/`night` hours (0–23) in time zone `tz` (e.g. `Asia/Kathmandu`). |
| `palette` | `aurora`, `glacier`, `ember`, `verdant`, `neon`, `mono` | Color palette. |
| `accent` | hex color, e.g. `ff7a59` | Overrides the palette's accent color. |
| `bg` | `sky`, `solid`, `transparent` | Background. |
| `anim` | `1`, `0` | Animation on or off. |
| `season` | `off`, `auto`, `winter`, `spring`, `summer`, `autumn` | Seasonal weather; `auto` follows the month. Add `hemi=south` for the southern hemisphere. |
| `w`, `h` | `960`, `360` | Image size in px (width 400–1600, height 200–900). |
| `scale` | `sqrt`, `linear`, `log` | How counts map to height; `sqrt` keeps one huge day from flattening the rest. |
| `title`, `axes` | `1`, `0` | Header and stats; count scale and date labels. |
| `markers`, `grid`, `celestial`, `clouds` | `1`/`0` | Date markers, grid lines, sun/moon/stars, clouds (scenic). |
| `snow`, `smooth`, `layers`, `forest`, `glow` | | Mountains: snowcaps, smoothing (0–100), layers (1–5), forest and glow (scenic). |
| `shape`, `density`, `bheight`, `windows`, `skyline`, `parks`, `street`, `rot`, `tilt` | | City: building shapes, density, height, lit windows, skyline and street details, camera rotation and tilt. |
| `curve`, `points`, `area` | | Graph: line smoothing, a dot per day, area fill. |

The easiest way to build an `options` string is to design it in the [online designer](https://subin-shk.github.io/github-contribution-visualizer/) and copy the workflow it generates.

## How to read it

- **Mountains:** each day is a peak whose summit sits at its contribution count on the y-axis. The back ridge is the 4-week average (7-day for 30 days), snow covers the top 40% of the scale, and a flag marks your busiest day.
- **City:** your GitHub calendar (weeks × weekdays) as an isometric district; the last 30 days become one street. Each active day is a tower sized and colored by its count, the busiest one is pinned, and a height ruler reads tower heights as contributions.
- **Graph:** a line chart of daily contributions on a true linear axis.

## FAQ

**Does it need a personal access token?**
No. The GitHub Action uses the token GitHub gives every workflow run, and the designer reads public contribution calendars without signing in.

**How often does the contribution graph update?**
On the workflow's schedule: every 6 hours by default, hourly with `theme=auto`. You can also run it any time from the Actions tab. GitHub may delay scheduled runs, and pauses them after 60 days without repository activity.

**Are private contributions included?**
The counts match the contribution graph on your public GitHub profile. If you've turned on "Include private contributions on my profile" in GitHub, those counts are included too, without any details about private repositories.

**Does the animation work in a GitHub README?**
Yes. The animation is CSS inside the SVG, which GitHub displays as an image. Viewers whose system asks for reduced motion see a still image.

**Can it follow GitHub's dark and light mode?**
Yes. Render two images in the same workflow, one with `theme=day` (`output: contribution-day.svg`) and one with `theme=night` (`output: contribution-night.svg`), add both to the commit step, and show them with a `<picture>` element:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./contribution-night.svg" />
  <img src="./contribution-day.svg" alt="My GitHub contributions" />
</picture>
```

**Can I use it outside my profile?**
Yes. Any repository can run the Action and show the SVG, and the CLI can render one locally (see [Development](#development)).

## Development

```bash
npm install
npm run dev     # http://localhost:3000
npm run check   # lint + typecheck + tests
```

Requires Node.js **22.18+** (the CLI and the GitHub Action run TypeScript directly via Node's built-in type stripping).

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js app |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suite |
| `npm run generate -- --user <login> --options "<query>" --out file.svg` | Render an SVG from the command line (`--demo` for sample data) |
| `npm run examples` | Re-render `examples/*.svg` |

> `npm test` goes through `scripts/test.mjs`, which starts Vitest from the real-cased project path. On Windows, a working directory with a lowercase drive letter (`d:\…`) otherwise makes Vitest load twice and fail with "failed to find the runner".

### Two ways to run the site

- **Design-only (no token; how the public site runs).** The site starts on clearly labeled demo data (stamped `DEMO DATA · not real GitHub activity`). When someone enters a username, the browser previews that account's public contribution calendar through the open, CORS-enabled [github-contributions-api](https://github-contributions-api.jogruber.de) (only the username is sent; see `src/lib/contributions/public-api.ts`), and they copy a GitHub Actions workflow that renders their real image in their own repository.
- **Live (with `GITHUB_TOKEN`).** The site also previews through the GitHub GraphQL API and offers a hosted image URL (`/api/world`). Every lookup and uncached README view spends your token's rate limit (about 5,000 requests per hour).

| Variable | Where | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | optional, server only | Enables live previews and hosted image URLs. A fine-grained token with **no permissions** can read public contribution calendars. Never prefix it with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SITE_URL` | optional | Public origin used in README image URLs. Defaults to the browser's origin. |
| `NEXT_PUBLIC_ACTION_REPO` | optional | `owner/repo` whose `action.yml` generated workflows use. Defaults to `subin-shk/github-contribution-visualizer`. |

### Hosted image URL (self-hosting)

Deploy the app with `GITHUB_TOKEN` set (Vercel works out of the box), and the Export panel gives you Markdown such as:

```md
![octocat's GitHub contributions as a city](https://your-deployment.example/api/world?user=octocat&style=city&theme=night)
```

The URL encodes every non-default setting and is cached for up to an hour. If rendering fails, the endpoint returns a readable SVG error card (HTTP 200) so GitHub shows a message instead of a broken image; the real error is in the `X-Contribution-World-Error` header.

| | Hosted URL | GitHub Action |
| --- | --- | --- |
| Needs a server | yes | no |
| Freshness | on request (≤ 1 h cache + GitHub's image proxy) | on schedule |
| Token | yours, on the server | the workflow's built-in token |
| Automatic day/night | at request time | hourly runs |

A README image can't run JavaScript or read the viewer's clock, so the automatic theme is decided when the image is rendered, in the time zone you configure (DST included).

### Deploying to GitHub Pages

`.github/workflows/pages.yml` publishes the designer to https://subin-shk.github.io/github-contribution-visualizer/ on every push to `main`. Pages serves static files only, so that build sets `STATIC_EXPORT=1`, leaves out the `/api` routes and runs in design-only mode. To publish a fork: **Settings → Pages → Source: GitHub Actions**, then push to `main`.

### How it works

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
                                   ├── graph.ts
                                   └── season.ts (snow, petals, fireflies, leaves)
                                                     ▼
            one SVG string ─► preview <img> · SVG/PNG download · /api/world · CLI · GitHub Action
```

- **Data:** `User.contributionsCollection.contributionCalendar` from the [GitHub GraphQL API](https://docs.github.com/en/graphql/reference/objects#contributioncalendar), the same source as the profile graph. One query fetches the last 365 days; the 30-day view is a slice of it. Results are cached in memory for 10 minutes, and concurrent requests for the same user are deduplicated.
- **Mapping:** `render/scale.ts` maps counts to height (`linear`, `sqrt` or `log`). In the mountains, each day is a peak whose apex sits exactly at its mapped height and the ridge is the envelope of all peaks. In the city, empty days are lots or parks and active days are towers from 0.35 lot units up to the configured maximum. The graph is always linear, with the axis top rounded up to a nice number.
- **Safety:** renderers build markup only through `render/svg.ts`, which escapes all text and attribute values, rejects event handlers, external `href`s and dangerous tags (`script`, `foreignObject`, `image`, `a`), and formats every number. `/api/world` responds with `Content-Security-Policy: default-src 'none'; sandbox`. URL parameters are whitelisted and clamped.

### Project layout

```
src/lib/contributions/  data provider, normalization, demo data, errors, cache
src/lib/config/         WorldConfig schema + URL codec, palettes, gallery presets
src/lib/theme/          time zones, day/night resolution, color tokens
src/lib/render/         svg builder, scales, frame, card, mountains, city, graph, seasons
src/lib/export/         Markdown/URL/<picture> builders, workflow YAML
src/lib/state/          generator reducer + persistence (settings only, never data)
src/app/api/            /api/contributions, /api/world (SVG), /api/status
src/components/         UI (Generator, Preview, ControlPanel, ExportPanel, …)
scripts/                generate.ts (CLI/Action), render-examples.ts, test.mjs
tests/                  Vitest suites
```

## Contributing

Ideas, new styles, palettes and fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), the [good first issues](https://github.com/subin-shk/github-contribution-visualizer/labels/good%20first%20issue) and the [changelog](CHANGELOG.md). If you use it on your profile, a ⭐ helps others find it.

## License

[MIT](LICENSE)
