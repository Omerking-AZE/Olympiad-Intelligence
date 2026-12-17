import "./PublicLanding.css";
import { LanguageSwitcher, useLanguage } from "./i18n";
import { LocationShareCard } from "./VisitorLocation";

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
  const { t } = useLanguage();
  return (
    <div className="oi-public-site">
      <header className="oi-public-header">
        <a className="oi-public-brand" href="#home" aria-label={t("Olympiad Intelligence home")}>
          <img className="oi-public-brand-mark" src="/favicon.svg" alt="" aria-hidden="true" />
          <span className="oi-public-brand-copy">
            <strong>OLYMPIAD</strong>
            <small>INTELLIGENCE</small>
          </span>
        </a>

        <nav className="oi-public-nav" aria-label={t("Main navigation")}>
          <a href="#home">{t("Home")}</a>
          <a href="#features">{t("Platform")}</a>
          <a href="#how-it-works">{t("How it works")}</a>
          <a href="#faq">{t("FAQ")}</a>
          <a href="#about">{t("About")}</a>
          <a href="#founder">{t("Founder")}</a>
          <a href="#contact-owner">{t("Contact owner")}</a>
        </nav>

        <LanguageSwitcher />

        <div className="oi-public-auth-actions">
          <button className="oi-public-login" type="button" onClick={onLogin}>{t("Log in")}</button>
          <button className="oi-public-signup" type="button" onClick={onSignup}>{t("Sign up")} <span>↗</span></button>
        </div>
      </header>

      <main>
        <section className="oi-public-hero" id="home" aria-labelledby="oi-public-title">
          <div className="oi-public-hero-copy">
            <div className="oi-public-eyebrow"><span /> {t("A focused space for mathematical growth")}</div>
            <h1 id="oi-public-title">{t("Think deeper.")}<br /><em>{t("Go further.")}</em></h1>
            <p className="oi-public-lead">
              {t("Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.")}
            </p>
            <div className="oi-public-hero-actions">
              <button className="oi-public-primary" type="button" onClick={onSignup}>{t("Create your account")} <span>↗</span></button>
              <button className="oi-public-secondary" type="button" onClick={onLogin}>{t("I already have an account")}</button>
            </div>
            <div className="oi-public-proofline">
              <span className="oi-public-proof-mark">✦</span>
              <span>{t("Practice with purpose")}</span>
              <i />
              <span>{t("Learn from every problem")}</span>
            </div>
          </div>

          <div className="oi-public-visual" aria-label={t("Illustration of a mathematics skill profile")}>
            <div className="oi-public-orbit oi-public-orbit-one" />
            <div className="oi-public-orbit oi-public-orbit-two" />
            <div className="oi-public-glow" />
            <div className="oi-public-profile-card">
              <div className="oi-public-card-top">
                <span className="oi-public-card-brand"><img className="oi-public-card-logo" src="/favicon.svg" alt="" /> OLYMPIAD INTELLIGENCE</span>
                <span className="oi-public-sample">{t("SAMPLE")}</span>
              </div>
              <div className="oi-public-card-rating">
                <div><small>{t("PERSONAL RATING")}</small><strong>87</strong><span>{t("OVR · ILLUSTRATIVE")}</span></div>
                <div className="oi-public-card-symbol"><img src="/default-avatar.svg" alt="" /></div>
              </div>
              <div className="oi-public-card-rule" />
              <div className="oi-public-card-label">{t("MATHEMATICAL SKILL PROFILE")}</div>
              <div className="oi-public-skill"><span>{t("Algebra").toUpperCase()}</span><i><b style={{ width: "82%" }} /></i><strong>82</strong></div>
              <div className="oi-public-skill"><span>{t("Geometry").toUpperCase()}</span><i><b style={{ width: "74%" }} /></i><strong>74</strong></div>
              <div className="oi-public-skill"><span>{t("NUMBER THEORY")}</span><i><b style={{ width: "91%" }} /></i><strong>91</strong></div>
              <div className="oi-public-skill"><span>{t("Proof").toUpperCase()}</span><i><b style={{ width: "68%" }} /></i><strong>68</strong></div>
              <div className="oi-public-card-bottom"><span>{t("SKILLS, NOT SHORTCUTS.")}</span><span>01 / 08</span></div>
            </div>
            <div className="oi-public-float-tag"><span>✦</span> {t("Built around your progress")}</div>
          </div>
        </section>

        <section className="oi-public-features" id="features" aria-labelledby="oi-public-features-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">{t("THE PLATFORM")}</span>
            <h2 id="oi-public-features-title">{t("A better way to approach")}<br /><em>{t("every challenge.")}</em></h2>
          </div>
          <div className="oi-public-feature-grid">
            {features.map((feature) => (
              <article className="oi-public-feature" key={feature.number}>
                <div className="oi-public-feature-top"><span>{feature.number} / 03</span><b>{feature.mark}</b></div>
                <h3>{t(feature.title)}</h3>
                <p>{t(feature.description)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="oi-public-how" id="how-it-works" aria-labelledby="oi-how-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">{t("HOW IT WORKS")}</span>
            <h2 id="oi-how-title">{t("Small steps.")}<br /><em>{t("Meaningful progress.")}</em></h2>
          </div>
          <div className="oi-public-steps">
            {steps.map((step) => (
              <article className="oi-public-step" key={step.number}>
                <span>{step.number}</span>
                <h3>{t(step.title)}</h3>
                <p>{t(step.description)}</p>
              </article>
            ))}
          </div>
          <p className="oi-public-method-note">
            {t("Ratings are estimates, not official results. They become more informative as you record more practice.")}
          </p>
        </section>

        <section className="oi-public-faq" id="faq" aria-labelledby="oi-faq-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">{t("QUESTIONS")}</span>
            <h2 id="oi-faq-title">{t("Good to")} <em>{t("know.")}</em></h2>
          </div>
          <div className="oi-public-faq-list">
            {faqs.map((faq) => (
              <details className="oi-public-faq-item" key={faq.question}>
                <summary>{t(faq.question)}<span aria-hidden="true">＋</span></summary>
                <p>{t(faq.answer)}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="oi-public-about" id="about" aria-labelledby="oi-about-title">
          <span className="oi-public-section-kicker">{t("ABOUT THE PROJECT / 01")}</span>
          <h2 id="oi-about-title">{t("A more intelligent way to approach mathematical olympiads.")}</h2>
          <p>
            {t("Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.")}
          </p>
          <div className="oi-public-about-tags">
            <span>{t("MATHEMATICS")}</span><span>{t("DATA & AI")}</span><span>{t("PROBLEM SOLVING")}</span>
          </div>
        </section>

        <section className="oi-public-founder" id="founder" aria-labelledby="oi-founder-title">
          <div className="oi-public-founder-visual">
            <div className="oi-public-founder-frame">
              <img src="/images/founder-portrait.jpg" alt={t("Omar Gadirli, founder of Olympiad Intelligence")} loading="lazy" />
              <span className="oi-public-founder-frame-label">{t("FOUNDER / BUILDER")}</span>
            </div>
            <span className="oi-public-founder-orbit oi-public-founder-orbit-one" />
            <span className="oi-public-founder-orbit oi-public-founder-orbit-two" />
          </div>
          <div className="oi-public-founder-copy">
            <span className="oi-public-section-kicker">{t("THE PERSON BEHIND THE PROJECT / 02")}</span>
            <h2 id="oi-founder-title">{t("The story behind")} <em>{t("the idea.")}</em></h2>
            <p className="oi-public-founder-intro">Omar Gadirli <span>{t("Founder & Developer")}</span></p>
            <p>
              {t("Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.")}
            </p>
            <p>
              {t("As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.")}
            </p>
            <p>
              {t("It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.")}
            </p>
            <div className="oi-public-founder-signoff"><span>{t("BUILT WITH CURIOSITY")}</span><span>{t("BAKU, AZERBAIJAN")}</span></div>
          </div>
        </section>

        <section className="oi-public-guides" id="guides" aria-labelledby="oi-guides-title">
          <div className="oi-public-section-heading">
            <span className="oi-public-section-kicker">{t("MATH OLYMPIAD LEARNING")}</span>
            <h2 id="oi-guides-title">{t("Learn with focused guides")}</h2>
            <p>{t("Original lessons on training, number theory, and combinatorics.")}</p>
          </div>
          <div className="oi-public-guides-grid">
            <a className="oi-public-guide-card" href="/learn/olympiad-practice/"><span className="oi-public-guide-number">01 / TRAINING</span><h3>Olympiad training</h3><p>A structured routine for choosing problems, making attempts, and learning from solutions.</p><strong>Read guide ↗</strong></a>
            <a className="oi-public-guide-card" href="/learn/number-theory/modular-arithmetic/"><span className="oi-public-guide-number">02 / NUMBER THEORY</span><h3>Modular arithmetic</h3><p>Use remainders and congruences to simplify integer problems.</p><strong>Read guide ↗</strong></a>
            <a className="oi-public-guide-card" href="/learn/combinatorics/pigeonhole-principle/"><span className="oi-public-guide-number">03 / COMBINATORICS</span><h3>Pigeonhole principle</h3><p>Turn finite categories into a guaranteed pair or repeated pattern.</p><strong>Read guide ↗</strong></a>
          </div>
          <a className="oi-public-guides-all" href="/learn/">All learning guides ↗</a>
        </section>

        <LocationShareCard />

        <section className="oi-public-legal" id="privacy-policy" aria-labelledby="oi-privacy-title">
          <div className="oi-public-legal-heading">
            <span className="oi-public-section-kicker">{t("DATA & PRIVACY")}</span>
            <h2 id="oi-privacy-title">{t("Privacy Policy")}</h2>
            <span className="oi-public-legal-updated">{t("Last updated: 17 December 2026")}</span>
          </div>
          <div className="oi-public-legal-copy">
            <p><strong>1. Who is responsible.</strong> Olympiad Intelligence is an educational project maintained by Omar Gadirli. For privacy questions or requests, contact the project owner at olympiad.intelligence@gmail.com or +994 55 613 53 51.</p>
            <p><strong>2. Information we collect.</strong> When you register, we process your display name, email address, salted password hash, account verification status, and security/session information. If you add a profile photo, the image is processed and stored with your account until you replace or remove it. Depending on features used, we also process recorded problem attempts, skill indicators, dates, notebook text/LaTeX/vector strokes, notebook titles and sharing settings, mock-contest answers, Weekly Challenge solution text and attached images, optional leaderboard participation, problem sets, community collections, moderation applications, reports, appeals, and your selected language. Email verification and password-reset links use random single-use tokens; the database stores token hashes and expiry/use status, not the original token. The homepage may display an optional location-consent dialog. No location request is made until you select “Yes, share my area” and then allow the browser location request. Coordinates are rounded in your browser to a roughly 10 km area before being sent, are visible only to authorized administrators, and expire after 30 days. This feature does not continuously track movement.</p>
            <p><strong>3. Information processed automatically.</strong> The hosting and infrastructure services may generate technical and security logs, which can include IP address, browser/device information, request time, and error diagnostics. These logs are controlled by the relevant service providers and are subject to their retention practices. The application uses an essential sign-in cookie to keep your account session active. It is HttpOnly, uses SameSite=Lax, and is configured for HTTPS in production. We do not currently use advertising cookies or third-party behavioural advertising trackers.</p>
            <p><strong>4. Why we use information.</strong> We use account information to provide and secure your account, save practice, operate challenges and mock contests, display your profile and player card, preserve notebooks and problem sets, enable sharing you choose, and respond to support or moderation requests. Technical logs help maintain reliability and protect the service. We do not sell personal information and do not currently display targeted advertising.</p>
            <p><strong>5. Where information is processed.</strong> The service relies on Vercel for website delivery, Render for the application API, Turso for the hosted database, and Google Apps Script/Gmail for account emails. Missing MathNet figures may be retrieved from the Hugging Face dataset viewer and cached temporarily on the API host. PDF export is generated in your browser and is not sent to a separate PDF provider. These providers may process information on systems located outside your country.</p>
            <p><strong>6. Sharing.</strong> Profiles, practice history, mock-contest answers, and notebooks are private by default. A notebook or page is viewable to people with its active share link only when you explicitly enable sharing; you can revoke the link. Copies already saved by another user remain independent and are not deleted when the original link is revoked. Community collections are public only when published. Weekly Challenge leaderboard participation is optional; if enabled, your display name and verified score may appear publicly. Weekly submissions and attached solution images are available to you and authorized reviewers. Moderators see only reports in queues assigned to them and cannot access private notebooks, contest submissions, or email addresses. Authorized administrators may access information needed to operate and secure the service. We do not sell account data.</p>
            <p><strong>7. Retention and deletion.</strong> Account and practice records are kept while the account remains active. Profile photos and user-created content are retained while associated with your account or while a public/shared item remains published, subject to removal, moderation, and applicable backup/security-log retention. Revoking a notebook link prevents future access through that link, but previously copied notebooks remain under the new owner’s control. Optional approximate-location records expire after 30 days. You may request access, correction, or deletion by emailing olympiad.intelligence@gmail.com.</p>
            <p><strong>8. Security.</strong> Passwords are protected using salted PBKDF2-HMAC-SHA-256 hashes; account-link tokens are stored as hashes; and the session cookie is HttpOnly. Reasonable technical and organizational safeguards are used, but no website, transmission, or storage system can be guaranteed completely secure. Keep your password private and contact the owner promptly if you believe your account has been accessed without permission.</p>
            <p><strong>9. Children and students.</strong> The service is designed for students and educational use. Do not create an account if you are under 13. If you are under 18, involve a parent or legal guardian and obtain their permission where required by the laws that apply to you. Location sharing is entirely optional; students should not share a location unless they and, where applicable, their parent or guardian are comfortable with the notice. We do not intentionally request home addresses or exact GPS coordinates. If you believe a child has provided personal information inappropriately, contact the owner so the matter can be reviewed.</p>
            <p><strong>10. Your choices and rights.</strong> Depending on where you live, you may have rights to request access to, correction of, or deletion of your personal information, or to object to or restrict certain processing. Contact the owner using the details above to make a request. You can also stop using the service and request account deletion.</p>
            <p><strong>11. Changes and contact.</strong> This policy may be updated when the service or its providers change. The latest version will be published on this page with its updated date. Questions and privacy requests can be sent to olympiad.intelligence@gmail.com.</p>
          </div>
        </section>

        <section className="oi-public-legal" id="terms-of-service" aria-labelledby="oi-terms-title">
          <div className="oi-public-legal-heading">
            <span className="oi-public-section-kicker">{t("SERVICE RULES")}</span>
            <h2 id="oi-terms-title">{t("Terms of Service")}</h2>
            <span className="oi-public-legal-updated">{t("Last updated: 17 December 2026")}</span>
          </div>
          <div className="oi-public-legal-copy">
            <p><strong>1. Agreement and eligibility.</strong> These Terms govern your use of Olympiad Intelligence. By creating an account or using the service, you agree to follow them. Do not create an account if you are under 13. If you are under 18, you should review these Terms with a parent or legal guardian and obtain their permission where required by applicable law. If you do not agree, do not use the account features.</p>
            <p><strong>2. Educational purpose; no official ratings.</strong> Olympiad Intelligence is an independent educational practice tool. Skill indicators, ratings, difficulty estimates, translations, extracted answers, and recommendations are experimental estimates and may be incomplete, incorrect, or out of date. They are not official olympiad ratings, contest results, school grades, certified assessments, or professional advice. Always check original problem statements and official competition materials, and ask a teacher when something is unclear.</p>
            <p><strong>3. Accounts and security.</strong> Provide a display name and email address that you are authorized to use. You are responsible for keeping your password and access to your email account secure, and for activity carried out through your account. Do not share your password or attempt to use another person's account. Email verification is required for new accounts. Notify the owner if you suspect unauthorized access.</p>
            <p><strong>4. Acceptable use.</strong> You must not access another user’s account or private information; interfere with or disrupt the service; bypass authentication, rate limits, or security measures; introduce harmful code; harvest personal information; impersonate another person; publish private information about others; harass users; or upload or distribute unlawful, abusive, or infringing material.</p>
            <p><strong>5. Your account information.</strong> You remain responsible for the information you submit. You confirm that you have the right to provide it and that it is accurate to the best of your knowledge. Do not submit personal information about another person unless you have a lawful basis and permission to do so. You can request correction or deletion by contacting the owner.</p>
            <p><strong>6. Intellectual property and third-party materials.</strong> The Olympiad Intelligence name, original interface, and original project materials belong to their respective owners. The service may include or refer to third-party mathematical problems, solutions, images, translations, datasets, or competition materials. Those materials remain subject to their own owners' rights and licence terms; their appearance on the service does not mean that the project owns them or grants you a right to redistribute them. Use third-party materials only as permitted by their applicable terms and law.</p>
            <p><strong>7. Availability and changes.</strong> The project is actively developed. Features, ratings, datasets, and content may be corrected, changed, suspended, or discontinued. The service may occasionally be unavailable for maintenance, provider outages, or technical issues. You should keep your own copies of any information you cannot afford to lose; uninterrupted access and permanent storage are not guaranteed.</p>
            <p><strong>8. Suspension and termination.</strong> The owner may restrict or suspend access where reasonably necessary to protect the service or users, respond to suspected abuse, comply with law, or address a breach of these Terms. You may stop using the service and request account deletion through the contact email in the Privacy Policy.</p>
            <p><strong>9. Disclaimers and liability.</strong> To the extent permitted by applicable law, the service is provided on an “as is” and “as available” basis, without a guarantee that it will be uninterrupted, error-free, secure, or suitable for every purpose. Nothing in these Terms excludes or limits a right or liability that cannot legally be excluded or limited, including mandatory consumer rights. To the extent permitted by law, the project owner is not responsible for indirect or consequential loss arising from reliance on estimates, translations, third-party content, temporary unavailability, or loss of data.</p>
            <p><strong>10. Privacy.</strong> Your use of the service is also governed by the Privacy Policy on this page. It explains what information is handled, why it is used, which service providers support the platform, and how to make a privacy request.</p>
            <p><strong>11. Changes to these Terms.</strong> These Terms may be updated as the platform develops or legal requirements change. The latest version and update date will be published here. Continued use after an updated version takes effect means you accept the updated Terms, to the extent permitted by applicable law. If you do not agree, stop using the service.</p>
            <p><strong>12. Contact.</strong> For questions about these Terms, account access, or the service, contact the project owner at olympiad.intelligence@gmail.com or +994 55 613 53 51.</p><p><strong>13. Community and shared content.</strong> Notebooks and pages are private unless you explicitly share them. Public community collections are visible after publication. Weekly Challenge leaderboard participation is optional. Share only material you have the right to use and avoid including private information about yourself or another person. Other users may copy public collections or explicitly shared notebooks; copies saved to another account are independent. Community content may be reported, reviewed, hidden, or restricted under the platform moderation process.</p>
          </div>
        </section>

        <section className="oi-public-contact" id="contact-owner" aria-labelledby="oi-contact-title">
          <span className="oi-public-section-kicker">{t("GET IN TOUCH")}</span>
          <h2 id="oi-contact-title">{t("Contact owner")}</h2>
          <p>{t("For questions, feedback, or support, you can reach the project owner through the contact details below.")}</p>
          <div className="oi-public-contact-details">
            <a href="https://github.com/Omerking-AZE/Olympiad-Intelligence/issues/new" target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">↗</span>
              <span><small>{t("FEEDBACK & IDEAS")}</small><strong>{t("Suggest a feature or report a bug")}</strong></span>
            </a>
            <a href="mailto:olympiad.intelligence@gmail.com">
              <span aria-hidden="true">✉</span>
              <span><small>{t("EMAIL")}</small><strong>olympiad.intelligence@gmail.com</strong></span>
            </a>
            <a href="tel:+994556135351">
              <span aria-hidden="true">☎</span>
              <span><small>{t("PHONE")}</small><strong>+994 55 613 53 51</strong></span>
            </a>
          </div>
        </section>
      </main>

      <footer className="oi-public-footer">
        <a className="oi-public-footer-brand" href="#home"><img className="oi-public-footer-mark" src="/favicon.svg" alt="" aria-hidden="true" /><span>OLYMPIAD INTELLIGENCE</span></a>
        <span>{t("Mathematical thinking · Practice · Progress")}</span>
        <div className="oi-public-footer-links">
          <a href="#privacy-policy">{t("Privacy")}</a>
          <a href="#terms-of-service">{t("Terms")}</a>
          <a href="/en?logo-gallery=1">{t("Choose logo")}</a>
          <a href="#home">{t("Back to top ↑")}</a>
        </div>
      </footer>
    </div>
  );
}
