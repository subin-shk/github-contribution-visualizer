/**
 * Where the public site lives, for canonical links, social cards, the sitemap and structured
 * data. Forks set SITE_CANONICAL_URL at build time.
 */
export const SITE_URL = (process.env.SITE_CANONICAL_URL || 'https://subin-shk.github.io/github-contribution-visualizer').replace(/\/+$/, '');
export const REPO_URL = 'https://github.com/subin-shk/github-contribution-visualizer';
export const MARKETPLACE_URL = 'https://github.com/marketplace/actions/contribution-visualizer';

export const SITE_NAME = 'GitHub Contribution Visualizer';
export const SITE_TITLE = 'Animated GitHub Contribution Graph for Your Profile README';
export const SITE_DESCRIPTION =
  'Turn your GitHub contribution graph into an animated SVG mountain range, 3D city or line chart for your profile README. Free GitHub Action, no token needed.';

/** Questions shown on the page and mirrored in its structured data, so the two never disagree. */
export const FAQ: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How do I add a contribution graph to my GitHub profile README?',
    a: 'Type your username above and pick a style, then copy the generated workflow into .github/workflows in your profile repository (the one named after your username) and run it once from the Actions tab. Then show contribution-world.svg in your README like any other image; it updates itself every few hours.',
  },
  {
    q: 'Do I need a personal access token?',
    a: 'No. The GitHub Action uses the token GitHub gives every workflow run, and this site previews public contribution calendars without signing in.',
  },
  {
    q: 'Does the animation work in a GitHub README?',
    a: 'Yes. The animation is CSS inside the SVG, which browsers play even when GitHub shows the file as an image. Viewers who prefer reduced motion see a still image.',
  },
  {
    q: 'Are private contributions included?',
    a: 'The counts match the contribution graph on your public GitHub profile. If you have turned on “Include private contributions on my profile”, those counts are included too, without any details about private repositories.',
  },
  {
    q: 'How often does the image update?',
    a: 'Every 6 hours by default, or hourly with the automatic day/night theme. You can also run the workflow any time from the Actions tab.',
  },
  {
    q: 'Is it free?',
    a: 'Yes. GitHub Contribution Visualizer is open source under the MIT license, and the Action runs on the free GitHub Actions minutes of your own repository.',
  },
];
