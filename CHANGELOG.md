# Changelog

All notable changes to this project. The GitHub Action follows [semantic versioning](https://semver.org): `@v1` always points to the latest compatible `1.x` release.

## [1.1.1] - 2026-12-03

- **Count scale on every style.** Modern mountains get a y-axis with contribution counts, and each day's summit now sits exactly at its count. Both city looks get a height ruler beside the district. Scenic mountains label counts whenever axes are on, not only with grid lines. `axes=0` hides them all.

## [1.1.0] - 2026-12-03

- **Seasons:** `season=winter|spring|summer|autumn` adds falling snow, drifting petals, fireflies or falling leaves to mountains and city. `season=auto` follows the month of your latest contribution (`hemi=south` for the southern hemisphere).
- New gallery presets: First Snow and Maple Avenue.
- README opens with the animated mountains.

## [1.0.0] - 2026-12-03

First release.

### Added

- Three styles: **Mountains**, **City** and a **Graph** of daily contributions.
- **Modern** look for mountains and city: stats header (contributions, busiest day, active days, longest streak), caption, legend, busiest-day flag or pin.
- **Scenic** look: layered ranges with forests and glow, and an illustrated city with parks, lamps and a skyline.
- Subtle CSS animation (stars, glow, windows, flag, pin, clouds) that plays in READMEs and respects reduced-motion settings; `anim=0` for a still image.
- Day, Night and Auto themes (IANA time zone, DST-safe), six palettes and a custom accent.
- Composite GitHub Action (`subin-shk/github-contribution-visualizer@v1`) that renders the SVG in your own repository with the built-in token.
- Web designer on GitHub Pages with real-account previews, SVG/PNG downloads and a workflow generator.
- Optional server mode with a hosted image endpoint (`/api/world`) when `GITHUB_TOKEN` is set.

[1.0.0]: https://github.com/subin-shk/github-contribution-visualizer/releases/tag/v1.0.0
