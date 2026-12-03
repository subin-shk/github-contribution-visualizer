# Contributing

Thanks for helping! Issues labeled [`good first issue`](https://github.com/subin-shk/github-contribution-visualizer/labels/good%20first%20issue) are a good place to start.

## Setup

```bash
npm install
npm run dev        # http://localhost:3000 (works without a token)
npm run check      # lint + typecheck + tests; CI runs the same
```

Node.js 22.18+ is required.

## Where things live

- `src/lib/render/`: the SVG renderers. Every image (site preview, downloads, the Action) comes from `renderWorld()` in `index.ts`.
- `src/lib/config/`: settings, URL codec, palettes and gallery presets.
- `src/components/`: the web designer.
- `tests/`: Vitest suites.

## Guidelines

- Build SVG only through the helpers in `src/lib/render/svg.ts`; they escape text and reject unsafe markup.
- Keep URL keys backwards compatible: README images in the wild depend on them.
- Add or update a test with every change, and run `npm run examples` if the look of an example changes.
- Describe what you changed and why in the pull request, with a screenshot for visual changes.
