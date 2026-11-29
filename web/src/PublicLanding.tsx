import "./PublicLanding.css";

type PublicLandingProps = {
  onLogin: () => void;
  onSignup: () => void;
};

const features = [
  {
    number: "01",
    mark: "∑",
    title: "Understand your strengths",
    description: "Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.",
  },
  {
    number: "02",
    mark: "⌕",
    title: "Find your next problem",
    description: "Explore an olympiad problem bank by topic, competition, and estimated difficulty.",
  },
  {
    number: "03",
    mark: "↗",
    title: "Make progress visible",
    description: "Record your practice, follow your progress, and develop a player card that reflects your work.",
  },
];

export default function PublicLanding({ onLogin, onSignup }: PublicLandingProps) {
  return (
    <div className="oi-public-site">
      <header className="oi-public-header">
        <a className="oi-public-brand" href="#home" aria-label="Olympiad Intelligence home">
          <span className="oi-public-brand-mark">∑</span>
          <span className="oi-public-brand-copy">
            <strong>OLYMPIAD</strong>
            <small>INTELLIGENCE</small>
          </span>
        </a>

        <nav className="oi-public-nav" aria-label="Main navigation">
          <a href="#home">Home</a>
          <a href="#features">Platform</a>
          <a href="#about">About</a>
          <a href="#contact-owner">Contact owner</a>
        </nav>

        <div className="oi-public-auth-actions">
          <button className="oi-public-login" type="button" onClick={onLogin}>Log in</button>
          <button className="oi-public-signup" type="button" onClick={onSignup}>Sign up <span>↗</span></button>
        </div>
      </header>

      <main>
        <section className="oi-public-hero" id="home" aria-labelledby="oi-public-title">
          <div className="oi-public-hero-copy">
            <div className="oi-public-eyebrow"><span /> A focused space for mathematical growth</div>
            <h1 id="oi-public-title">Think deeper.<br /><em>Go further.</em></h1>
            <p className="oi-public-lead">
              Olympiad Intelligence helps students explore challenging mathematics,
              understand their skills, and make every practice session count.
            </p>
            <div className="oi-public-hero-actions">
              <button className="oi-public-primary" type="button" onClick={onSignup}>Create your account <span>↗</span></button>
              <button className="oi-public-secondary" type="button" onClick={onLogin}>I already have an account</button>
            </div>
            <div className="oi-public-proofline">
              <span className="oi-public-proof-mark">✦</span>
              <span>Practice with purpose</span>
              <i />
              <span>Learn from every problem</span>
            </div>
          </div>

          <div className="oi-public-visual" aria-label="Illustration of a mathematics skill profile">
            <div className="oi-public-orbit oi-public-orbit-one" />
            <div className="oi-public-orbit oi-public-orbit-two" />
            <div className="oi-public-glow" />
            <div className="oi-public-profile-card">
              <div className="oi-public-card-top">
                <span>∑ &nbsp; OLYMPIAD INTELLIGENCE</span>
                <span className="oi-public-sample">SAMPLE</span>
              </div>
              <div className="oi-public-card-rating">
                <div><small>PERSONAL RATING</small><strong>87</strong><span>OVR · ILLUSTRATIVE</span></div>
                <div className="oi-public-card-symbol">∑</div>
              </div>
              <div className="oi-public-card-rule" />
              <div className="oi-public-card-label">MATHEMATICAL SKILL PROFILE</div>
              <div className="oi-public-skill"><span>ALGEBRA</span><i><b style={{ width: "82%" }} /></i><strong>82</strong></div>
              <div className="oi-public-skill"><span>GEOMETRY</span><i><b style={{ width: "74%" }} /></i><strong>74</strong></div>
              <div className="oi-public-skill"><span>NUMBER THEORY</span><i><b style={{ width: "91%" }} /></i><strong>91</strong></div>
              <div className="oi-public-skill"><span>PROOF</span><i><b style={{ width: "68%" }} /></i><strong>68</strong></div>
              <div className="oi-public-card-bottom"><span>SKILLS, NOT SHORTCUTS.</span><span>01 / 08</span></div>
            </div>
            <div className="oi-public-float-tag"><span>✦</span> Built around your progress</div>
          </div>
        </section>

        <section className="oi-public-features" id="features" aria-labelledby="oi-public-features-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">THE PLATFORM</span>
            <h2 id="oi-public-features-title">A better way to approach<br /><em>every challenge.</em></h2>
          </div>
          <div className="oi-public-feature-grid">
            {features.map((feature) => (
              <article className="oi-public-feature" key={feature.number}>
                <div className="oi-public-feature-top"><span>{feature.number} / 03</span><b>{feature.mark}</b></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="oi-public-placeholder" id="about" aria-labelledby="oi-about-title">
          <span>01 — INFORMATION</span>
          <h2 id="oi-about-title">About</h2>
        </section>

        <section className="oi-public-placeholder oi-public-placeholder-last" id="contact-owner" aria-labelledby="oi-contact-title">
          <span>02 — GET IN TOUCH</span>
          <h2 id="oi-contact-title">Contact owner</h2>
        </section>
      </main>

      <footer className="oi-public-footer">
        <a className="oi-public-footer-brand" href="#home">∑ &nbsp; OLYMPIAD INTELLIGENCE</a>
        <span>Mathematical thinking · Practice · Progress</span>
        <a href="#home">Back to top ↑</a>
      </footer>
    </div>
  );
}
