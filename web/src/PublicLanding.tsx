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

const steps = [
  {
    number: "01",
    title: "Create your account",
    description: "Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.",
  },
  {
    number: "02",
    title: "Choose a problem",
    description: "Explore the problem bank and find tasks by subject, competition, and estimated difficulty.",
  },
  {
    number: "03",
    title: "Record and reflect",
    description: "Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.",
  },
];

const faqs = [
  {
    question: "Is the rating an official olympiad score?",
    answer: "No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.",
  },
  {
    question: "How does my profile change?",
    answer: "When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.",
  },
  {
    question: "Are all problems available in English?",
    answer: "Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.",
  },
  {
    question: "Can other students see my account?",
    answer: "The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.",
  },
  {
    question: "What if I forget my password?",
    answer: "Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.",
  },
  {
    question: "Does Olympiad Intelligence replace teachers or official sources?",
    answer: "No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.",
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
          <a href="#how-it-works">How it works</a>
          <a href="#faq">FAQ</a>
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

        <section className="oi-public-how" id="how-it-works" aria-labelledby="oi-how-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">HOW IT WORKS</span>
            <h2 id="oi-how-title">Small steps.<br /><em>Meaningful progress.</em></h2>
          </div>
          <div className="oi-public-steps">
            {steps.map((step) => (
              <article className="oi-public-step" key={step.number}>
                <span>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
          <p className="oi-public-method-note">
            Ratings are estimates, not official results. They become more informative as you record more practice.
          </p>
        </section>

        <section className="oi-public-faq" id="faq" aria-labelledby="oi-faq-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">QUESTIONS</span>
            <h2 id="oi-faq-title">Good to <em>know.</em></h2>
          </div>
          <div className="oi-public-faq-list">
            {faqs.map((faq) => (
              <details className="oi-public-faq-item" key={faq.question}>
                <summary>{faq.question}<span aria-hidden="true">＋</span></summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="oi-public-about" id="about" aria-labelledby="oi-about-title">
          <span className="oi-public-section-kicker">ABOUT THE PROJECT</span>
          <h2 id="oi-about-title">A workspace for thoughtful mathematics practice.</h2>
          <p>
            Olympiad Intelligence is an educational project focused on mathematical problem practice,
            skill reflection, and problem difficulty analysis. Its indicators are designed to support
            learning — not to replace teachers, official contest results, or a student's own judgement.
          </p>
        </section>

        <section className="oi-public-legal" id="privacy-policy" aria-labelledby="oi-privacy-title">
          <div className="oi-public-legal-heading">
            <span className="oi-public-section-kicker">DATA & PRIVACY</span>
            <h2 id="oi-privacy-title">Privacy Policy</h2>
            <span className="oi-public-draft-label">Draft · 29 November 2026</span>
          </div>
          <div className="oi-public-legal-copy">
            <p><strong>Information this service handles.</strong> If you create an account, the platform stores your display name, email address, a salted password hash, and the practice activity you choose to record, such as problems marked solved or attempted and the resulting skill indicators. The application does not need your school, home address, date of birth, or other sensitive personal details to provide the current features.</p>
            <p><strong>How information is used.</strong> Account information is used to authenticate you, provide your private workspace, preserve your practice history, recover access, and protect the service. The platform does not currently run advertising or sell account information.</p>
            <p><strong>Passwords and cookies.</strong> Passwords are not stored as readable text; the server stores salted PBKDF2-HMAC-SHA-256 password hashes. The sign-in session uses an HttpOnly cookie with SameSite=Lax. Production deployment should set the Secure cookie flag so browsers send it only over HTTPS.</p>
            <p><strong>Service providers.</strong> The website, API, database, and email delivery may be processed by the infrastructure providers configured by the project owner, currently including Vercel, Render, Turso, and an SMTP email provider. These providers process data as needed to operate the service and under their own terms.</p>
            <p><strong>Retention and requests.</strong> Account and practice data is retained while an account remains active. The current version does not yet provide a self-service account deletion control. The project owner can be contacted using the email address and phone number in the Contact owner section. Account deletion requests can be sent to the owner by email.</p>
            <p><strong>Students under the age of majority.</strong> The platform is intended for educational use. Younger students should use it with a parent or guardian where required by the rules that apply to them. Do not enter information about another person without permission.</p>
            <p><strong>Changes.</strong> This policy may be updated as the platform changes. The date above indicates when this draft was prepared, not a guarantee of legal compliance in every country.</p>
          </div>
        </section>

        <section className="oi-public-legal" id="terms-of-service" aria-labelledby="oi-terms-title">
          <div className="oi-public-legal-heading">
            <span className="oi-public-section-kicker">SERVICE RULES</span>
            <h2 id="oi-terms-title">Terms of Service</h2>
            <span className="oi-public-draft-label">Draft · 29 November 2026</span>
          </div>
          <div className="oi-public-legal-copy">
            <p><strong>Educational purpose.</strong> Olympiad Intelligence is a practice and learning aid. Its ratings, difficulty estimates, recommendations, translations, and extracted answers may be incomplete or inaccurate. They are not official competition scores, certified assessments, or a substitute for teachers and original contest materials.</p>
            <p><strong>Accounts.</strong> Keep your login details private, use an email address you control, and provide accurate account information. You are responsible for activity carried out through your account. Email verification is required for new accounts.</p>
            <p><strong>Acceptable use.</strong> Do not attempt to disrupt the service, access another user's account or data, bypass security controls, upload malicious content, or use the platform in a way that violates applicable law or the rights of others.</p>
            <p><strong>Problem sources and intellectual property.</strong> The platform may reference problem statements, translations, or materials originating from third-party competitions and collections. Their respective owners retain their rights. The project does not claim ownership of third-party source material.</p>
            <p><strong>Availability and changes.</strong> Features may be changed, paused, or removed as the project develops. The service is provided as an educational project without a promise of uninterrupted availability, error-free results, or permanent data availability.</p>
            <p><strong>Minors.</strong> If you are a minor, use the service with a parent or guardian where required by applicable rules. Do not use the platform to share private information about yourself or another person.</p>
            <p><strong>Questions.</strong> The project owner can be contacted using the details in the Contact owner section. These draft terms should be reviewed for the countries in which the service will be offered before broad public launch.</p>
          </div>
        </section>

        <section className="oi-public-contact" id="contact-owner" aria-labelledby="oi-contact-title">
          <span className="oi-public-section-kicker">GET IN TOUCH</span>
          <h2 id="oi-contact-title">Contact owner</h2>
          <p>For questions, feedback, or support, you can reach the project owner through the contact details below.</p>
          <div className="oi-public-contact-details">
            <a href="mailto:olympiad.intelligence@gmail.com">
              <span aria-hidden="true">✉</span>
              <span><small>EMAIL</small><strong>olympiad.intelligence@gmail.com</strong></span>
            </a>
            <a href="tel:+994556135351">
              <span aria-hidden="true">☎</span>
              <span><small>PHONE</small><strong>+994 55 613 53 51</strong></span>
            </a>
          </div>
        </section>
      </main>

      <footer className="oi-public-footer">
        <a className="oi-public-footer-brand" href="#home">∑ &nbsp; OLYMPIAD INTELLIGENCE</a>
        <span>Mathematical thinking · Practice · Progress</span>
        <div className="oi-public-footer-links">
          <a href="#privacy-policy">Privacy</a>
          <a href="#terms-of-service">Terms</a>
          <a href="#home">Back to top ↑</a>
        </div>
      </footer>
    </div>
  );
}
