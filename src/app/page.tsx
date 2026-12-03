import { Generator } from '@/components/Generator.tsx';
import { Logo } from '@/components/Logo.tsx';

export default function Home() {
  return (
    <>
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
            <a href="#how-it-works">How it works</a>
          </nav>
        </div>
      </header>

      <main id="main" className="container">
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title" className="hero__title">
            Your GitHub activity, <span className="hero__accent">reimagined.</span>
          </h1>
          <p className="hero__lead">
            Turn a year of real contributions into a mountain range, a miniature city or a clean line graph. Tune it, then put it in your profile README as an SVG.
          </p>
        </section>

        <Generator />

        <section id="how-it-works" className="how" aria-labelledby="how-title">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="h2">
            Honest data, one renderer, two ways to publish
          </h2>
          <div className="how__grid">
            <article>
              <h3>Real contribution data</h3>
              <p>
                Counts come from GitHub’s GraphQL <code>contributionCalendar</code>, the same source as your profile graph. The token stays on the server. Zero-contribution days stay
                zero, and demo data is always stamped as demo.
              </p>
            </article>
            <article>
              <h3>Same pixels everywhere</h3>
              <p>
                The preview, the downloads, the hosted image and the GitHub Action all run one SVG renderer. Text is escaped and the output contains no scripts, links or external
                resources, so it renders safely inside GitHub’s image proxy.
              </p>
            </article>
            <article>
              <h3>Hosted URL</h3>
              <p>
                Deploy this app (e.g. on Vercel) with a <code>GITHUB_TOKEN</code>. Your README then points at <code>/api/world?user=…</code>, which renders fresh data on request,
                cached for up to an hour.
              </p>
            </article>
            <article>
              <h3>Day, night and Auto</h3>
              <p>
                README images can’t run JavaScript or read the viewer’s clock. Auto mode is decided when the image is rendered, in the time zone you choose. To follow each viewer’s
                GitHub light/dark setting instead, export the <code>&lt;picture&gt;</code> variant.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span>GitHub Contribution Visualizer. Not affiliated with GitHub.</span>
          <span>Contribution data © its owners, from GitHub’s public contribution calendar.</span>
        </div>
      </footer>
    </>
  );
}
