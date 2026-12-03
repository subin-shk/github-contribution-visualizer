import { Generator } from '@/components/Generator.tsx';
import { Logo } from '@/components/Logo.tsx';
import { FAQ, MARKETPLACE_URL, REPO_URL, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site.ts';

/** Structured data: what the tool is, and the FAQ shown on the page. */
const STRUCTURED_DATA = [
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    alternateName: 'Contribution Visualizer',
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/og.png`,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web, GitHub Actions',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    license: 'https://opensource.org/licenses/MIT',
    codeRepository: REPO_URL,
    sameAs: [REPO_URL, MARKETPLACE_URL],
    author: { '@type': 'Person', name: 'subin-shk', url: 'https://github.com/subin-shk' },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  },
];

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, '\\u003c') }} />
      <header className="site-header">
        <div className="container site-header__inner">
          <a href="#main" className="brand">
            <Logo />
            <span>GitHub Contribution Visualizer</span>
          </a>
          <nav aria-label="Primary" className="nav">
            <a href="#preview">Generator</a>
            <a href="#export">Export</a>
            <a href="#gallery">Gallery</a>
            <a href="#faq">FAQ</a>
          </nav>
        </div>
      </header>

      <main id="main" className="container">
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title" className="hero__title">
            Your GitHub contribution graph, <span className="hero__accent">reimagined.</span>
          </h1>
          <p className="hero__lead">
            Turn your real GitHub contributions into an animated mountain range, an isometric city or a clean line chart for your profile README. Preview any username here, then
            add one free GitHub Action. No token, no sign-up.
          </p>
        </section>

        <Generator />

        <section id="how-it-works" className="how" aria-labelledby="how-title">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="h2">
            A GitHub Action that keeps your profile README up to date
          </h2>
          <div className="how__grid">
            <article>
              <h3>Real contribution data</h3>
              <p>
                The Action reads your contribution calendar from GitHub’s API, the same source as your profile graph, so every count matches. Zero-contribution days stay zero, and
                demo images are always stamped as demo.
              </p>
            </article>
            <article>
              <h3>No token, no server</h3>
              <p>
                The workflow runs in your own repository with the token GitHub gives every run, renders a fresh SVG every few hours and commits it next to your README. Nothing to
                host, nothing to sign up for.
              </p>
            </article>
            <article>
              <h3>Animated, and safe to embed</h3>
              <p>
                Stars twinkle, snow falls and flags wave with plain CSS inside the SVG, which plays in GitHub READMEs. The file has no scripts, links or external resources, and it
                holds still for viewers who prefer reduced motion.
              </p>
            </article>
            <article>
              <h3>Day, night and seasons</h3>
              <p>
                Pick day, night or an automatic theme that switches in your time zone, and let the scene follow the seasons: snow in winter, petals in spring, fireflies in summer and
                leaves in autumn.
              </p>
            </article>
          </div>
        </section>

        <section id="faq" className="how" aria-labelledby="faq-title">
          <p className="eyebrow">FAQ</p>
          <h2 id="faq-title" className="h2">
            Questions about GitHub contribution graphs
          </h2>
          <div className="how__grid how__grid--faq">
            {FAQ.map(({ q, a }) => (
              <article key={q}>
                <h3>{q}</h3>
                <p>{a}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span>
            GitHub Contribution Visualizer · <a href={REPO_URL}>Source on GitHub</a> · <a href={MARKETPLACE_URL}>GitHub Marketplace</a> · MIT license. Not affiliated with GitHub.
          </span>
          <span>Contribution data © its owners, from GitHub’s public contribution calendar.</span>
        </div>
      </footer>
    </>
  );
}
