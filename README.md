# Olympiad Intelligence

**A data-informed mathematics olympiad practice platform and research project.**

Olympiad Intelligence combines a mathematical problem bank, private student workspaces, skill tracking, difficulty research, and adaptive practice recommendations. It is designed to help students explore olympiad problems, reflect on their mathematical strengths, and make their preparation more structured.

<p align="left">
  <a href="https://olympiad-intelligence.vercel.app/en"><strong>Open the live website →</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Omerking-AZE/Olympiad-Intelligence/issues">Report an issue</a>
</p>

[![Python CI](https://github.com/Omerking-AZE/Olympiad-Intelligence/actions/workflows/python-ci.yml/badge.svg?branch=main)](https://github.com/Omerking-AZE/Olympiad-Intelligence/actions/workflows/python-ci.yml)
[![Web CI](https://github.com/Omerking-AZE/Olympiad-Intelligence/actions/workflows/web-ci.yml/badge.svg?branch=main)](https://github.com/Omerking-AZE/Olympiad-Intelligence/actions/workflows/web-ci.yml)

> **Project status — 17 December 2026:** The public website and the main account-based practice workflow are live. Research models, localization coverage, and some account-management features are still evolving. Difficulty estimates and skill ratings are experimental learning indicators, not official olympiad results.

---

## Live website

The site supports eight interface languages. Language choice is saved in the browser and reflected in the URL.

| Language | Direct link |
|---|---|
| English | [olympiad-intelligence.vercel.app/en](https://olympiad-intelligence.vercel.app/en) |
| Español | [olympiad-intelligence.vercel.app/es](https://olympiad-intelligence.vercel.app/es) |
| Türkçe | [olympiad-intelligence.vercel.app/tr](https://olympiad-intelligence.vercel.app/tr) |
| Azərbaycan dili | [olympiad-intelligence.vercel.app/az](https://olympiad-intelligence.vercel.app/az) |
| 中文 | [olympiad-intelligence.vercel.app/zh](https://olympiad-intelligence.vercel.app/zh) |
| Русский | [olympiad-intelligence.vercel.app/ru](https://olympiad-intelligence.vercel.app/ru) |
| Français | [olympiad-intelligence.vercel.app/fr](https://olympiad-intelligence.vercel.app/fr) |
| Deutsch | [olympiad-intelligence.vercel.app/de](https://olympiad-intelligence.vercel.app/de) |

The root URL uses English on a first visit. After a visitor chooses a language, the preference is saved and restored on later visits. Locale-prefixed URLs can also be opened directly, refreshed, and navigated with the browser Back/Forward buttons.

---

## What is implemented

The following features are present in the current application.

| Area | Implemented functionality |
|---|---|
| Public website | Home, Platform, How it works, FAQ, About, Founder, Privacy Policy, Terms of Service, and Contact sections |
| Localization | English, Spanish, Turkish, Azerbaijani, Chinese, Russian, French, and German; locale-prefixed URLs and saved language preference |
| Authentication | Email/password sign-up and sign-in, email verification, resend verification, forgot-password and password-reset flows |
| Account security | One-use verification/reset links, 10-minute link expiry, salted PBKDF2-HMAC-SHA-256 password hashes, and signed HTTP-only sessions |
| Private workspace | Advanced Overview, eight skill areas, activity history, personal records, and deterministic practice recommendations |
| Problem bank | Search and filters, full statements, MathNet figures, source-language labels, translation status, and answer display when available |
| Daily Problem | UTC-reset daily olympiad practice, participation tracking, and streaks |
| Weekly Challenge | Weekly problem, private solution submission, optional verified leaderboard, and reviewer workflow |
| Mock Contests | One-day and two-day contests, saved answers, question papers, answer sheets, and direct PDF downloads |
| Training Roadmaps | Multiple personal roadmaps with exam dates, weekly targets, milestones, and problem recommendations |
| Solution Notebook | Private multi-page notebooks with LaTeX, vector ink, four backgrounds, optional share links, independent copies, and direct PDF downloads |
| Custom Problem Sets | Private collections of selected olympiad problems |
| Community Collections | Optional public collections, copying, reporting, moderator review, appeals, and audit history |
| Profile and player card | Editable profile photo with a default silhouette, privacy preferences, and downloadable PNG player card |
| PDF export | Browser-generated PDF downloads for notebook pages and mock-contest papers; no print dialog is opened |
| Operations | Vercel frontend, Render API, Turso database, on-demand MathNet image recovery/cache, and Gmail delivery relay |
| Operations | Vercel-hosted frontend, Render API, Turso database support, and Gmail delivery through a Google Apps Script HTTPS relay |

### The eight skill areas

- Algebra
- Geometry
- Number theory
- Discrete mathematics
- Proof
- Reasoning
- Calculation
- Case analysis

### What the ratings mean

Ratings are personal practice estimates derived from recorded attempts and the current project methodology. They are not official contest ratings, exam grades, or a public ranking of students. A new account starts from a neutral baseline; ratings become more informative as practice data accumulates.

### Problem language and translation

Original problem statements are preserved. Where an English machine translation exists, it is stored separately and identified as machine-translated so that students can check mathematical wording against the source. Some records may still be awaiting translation. A translation should not be treated as an authoritative replacement for the original statement.

---

## Current completion status

This section distinguishes what is already implemented from work that remains.

### Completed

- [x] Public website published at [olympiad-intelligence.vercel.app](https://olympiad-intelligence.vercel.app/).
- [x] Responsive public landing page with platform overview, FAQ, About, Founder, contact, privacy, and terms sections.
- [x] Eight-language selector with circular SVG flags and a refined dropdown.
- [x] Locale-prefixed routes, saved language preference, and browser navigation support.
- [x] Private email/password accounts with email verification.
- [x] Password recovery and verification links with 10-minute expiry.
- [x] Session restoration after a page refresh.
- [x] Per-account skill ratings and practice history.
- [x] Searchable MathNet problem bank and problem-detail view.
- [x] Solved/attempted recording with duplicate-attempt protection.
- [x] Personalized problem recommendations.
- [x] PNG player-card export.
- [x] Production frontend/API/database integration and automated Python/Web CI workflows.

### Remaining and planned

| Priority | Task | Current situation |
|---|---|---|
| High | Complete localization review | Core interface and navigation support eight languages. Long-form legal text remains in English and should receive a fluent-reader review before broad public use. |
| High | Self-service account deletion | Users can contact the project owner to request account deletion; an in-app deletion flow and confirmation process still need to be implemented. |
| Medium | Google sign-in | Backend and frontend code are present, but the Google sign-in UI is intentionally disabled. Enable it only after the Google client and domain/consent configuration are ready. See [production setup](docs/PRODUCTION_SETUP.md#4-add-google-sign-in-free). |
| Medium | Problem-report UI | The API has a report endpoint, but the current private workspace still needs a user-facing form and a clear review workflow. |

| Medium | Difficulty-model evaluation | Improve validation against human difficulty assessments, analyze prediction errors, and document model limitations. Current estimates remain experimental. |
| Medium | Recommendation evaluation | The current ranking is rule-based. Compare it with alternative ranking methods and evaluate whether recommendations are useful to students. |
| Medium | Data quality and translation review | Continue checking competition metadata, problem matching, source attribution, original statements, figures, and machine-generated translations. |
| Before broad public launch | Legal and policy review | Review the Privacy Policy and Terms for the countries in which the service will be offered, especially because the intended audience includes students and may include minors. |
| Before open-source release | Choose a repository license | No root-level LICENSE file is currently present. Select a license only after reviewing the project's own code and third-party dataset/content rights. |
| Operational | Image cache durability | MathNet images are retrieved on demand and cached on the API host. The cache is temporary on the current free host; the source dataset remains authoritative. |

Google sign-in is deliberately off for now. With the free shared `vercel.app` address, Google's Testing mode is suitable for a small test group but is not the same as a fully verified public sign-in rollout. The production guide documents the current limitation and activation steps.

---

## Research and data

### MathNet

The application imports the MathNet v0 training split from [ShadenA/MathNet](https://huggingface.co/datasets/ShadenA/MathNet). The production API health endpoint reported **27,817 problems** on 30 November 2026.

The repository also contains research datasets and reports generated from a smaller working sample. Do not confuse those sample-based research results with the full problem bank used by the application.

The data pipeline preserves source metadata such as country, competition, language, topics, booklet/source information, solutions when available, final answers, and problem images.

### Research pipeline

The research code explores measurable characteristics of olympiad questions and solutions, including:

- Problem metadata, domains, and problem types
- Solution length and structure
- Equation usage and equation density
- Proof and reasoning indicators
- Case analysis and major solution steps
- Difficulty signals and model evaluation
- Problem similarity and domain-based recommendations

The difficulty engine combines multiple signals and produces an estimated score/label. These estimates are experimental and should not be interpreted as official olympiad difficulty classifications.

### Data pipeline diagram

~~~text
MathNet source data
        |
        v
Dataset inspection and conversion
        |
        v
Problem feature engineering
        |
        v
Solution feature extraction
        |
        v
Feature and data-quality analysis
        |
        v
Difficulty signal engineering
        |
        v
Difficulty models and evaluation
        |
        v
Similarity and recommendation research
~~~

### Data documentation

- [Data overview](data/README.md)
- [Data dictionary](docs/data_dictionary.md)
- [Data schema](docs/data_schema.md)
- [Mathematical taxonomy](docs/taxonomy.md)
- [Production setup](docs/PRODUCTION_SETUP.md)

### Attribution and data rights

The project uses MathNet v0, by Shaden Alshammari and collaborators (ICLR 2026). See the [MathNet project](https://mathnet.mit.edu) and [Hugging Face dataset card](https://huggingface.co/datasets/ShadenA/MathNet) for the paper and dataset terms.

Dataset-level licensing does not automatically override rights claimed by an originating country, contest, or booklet publisher. Keep source, country, competition, and booklet metadata attached to records, and check the applicable rights before redistributing problem statements, solutions, or images.

---

## Technology and architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React, TypeScript, Vite | Public website and private student workspace |
| Styling | CSS | Responsive interface and visual components |
| Mathematical rendering | KaTeX | Mathematical notation |
| Backend | Python | Authentication, problem bank, profiles, attempts, and API |
| Local persistence | SQLite | Local development database |
| Hosted persistence | Turso / libSQL | Production database when configured |
| Frontend hosting | Vercel | Static web app and API path rewrites |
| API hosting | Render | Python application API |
| Account email | Google Apps Script and Gmail | Verification and password-reset messages |
| CI | GitHub Actions | Python tests, web build, and lint |

The frontend sends API requests to same-origin `/api/*` paths. Vercel rewrites those requests to the Render API service. The API uses Turso when `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are configured; otherwise it uses a local SQLite database.

---

## Repository structure

~~~text
Olympiad-Intelligence/
├── .github/
│   └── workflows/
│       ├── python-ci.yml
│       └── web-ci.yml
├── data/
│   ├── feedback/
│   ├── metadata/
│   └── processed/
├── docs/
│   ├── PRODUCTION_SETUP.md
│   ├── data_dictionary.md
│   ├── data_schema.md
│   └── taxonomy.md
├── google_apps_script/
│   ├── Code.gs
│   └── appsscript.json
├── reports/
├── src/
│   ├── app_server.py
│   ├── platform_store.py
│   ├── import_mathnet_full.py
│   ├── difficulty_engine.py
│   ├── adaptive_recommendations.py
│   ├── student_rating.py
│   ├── student_profile.py
│   ├── extract_solution_features.py
│   ├── analyze_solution_features.py
│   ├── translate_mathnet.py
│   └── similarity/
├── tests/
│   ├── test_auth_security.py
│   └── test_smoke.py
├── web/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── App.tsx
│   │   ├── AuthApp.tsx
│   │   ├── PublicLanding.tsx
│   │   ├── i18n.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vercel.json
├── requirements.txt
├── requirements-translation.txt
└── README.md
~~~

Local databases, downloaded images, environment files, and generated runtime data should remain outside version control.

---

## Run locally

### Requirements

- Python 3.12.11 (repository runtime pin; Python CI currently tests with Python 3.13)
- Node.js 22 (used by Web CI)
- npm
- Internet access for the first MathNet dataset import

### 1. Clone the repository

~~~bash
git clone https://github.com/Omerking-AZE/Olympiad-Intelligence.git
cd Olympiad-Intelligence
~~~

### 2. Install Python dependencies

~~~bash
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

python -m pip install --upgrade pip
pip install -r requirements.txt
~~~

### 3. Import the full MathNet problem bank

Run this once from the repository root. It downloads the MathNet train split, imports problem records, and extracts available figures into the local data directory.

~~~bash
python src/import_mathnet_full.py
~~~

The importer creates/updates the local database. If Turso environment variables are set, the application store uses Turso instead of local SQLite.

If a database was imported before the language-detection update and still has missing/compound language labels, run:

~~~bash
python src/detect_mathnet_languages.py
~~~

### 4. Start the API

In the first terminal, from the repository root:

~~~bash
python src/app_server.py
~~~

By default, the API listens at `http://127.0.0.1:8000`.

### 5. Start the frontend

In a second terminal:

~~~bash
cd web
npm ci
npm run dev
~~~

Open the local Vite URL shown in the terminal (normally [http://localhost:5173](http://localhost:5173)). Vite proxies `/api/*` to the local Python API at `http://127.0.0.1:8000` by default.

### Optional: translate non-English MathNet records

The original problem and solution text is preserved. English display text is stored separately. To run the local machine-translation pipeline:

~~~bash
pip install -r requirements-translation.txt
python src/translate_mathnet.py
~~~

This optional pipeline uses PyTorch, Transformers, SentencePiece, and the configured multilingual model. Model downloads can be large. Machine-translated mathematical text should be checked against the original before relying on it.

### Useful commands

From the repository root:

~~~bash
# Inspect source data
python src/inspect_mathnet.py

# Convert the research working dataset
python src/convert_mathnet.py

# Engineer problem-level features
python src/feature_engineering.py

# Extract and analyze solution features
python src/extract_solution_features.py
python src/analyze_solution_features.py

# Run Python tests
python -m unittest discover -s tests -v
~~~

Some research scripts expect source exports in the local raw-data directory. See [data/README.md](data/README.md) before running the research pipeline.

---

## Production configuration

The live application uses separate frontend and API hosting.

- **Vercel:** serves the React/Vite frontend from the `web/` directory.
- **Render:** runs the Python API.
- **Turso:** stores hosted user accounts, practice records, and problem data.
- **Google Apps Script/Gmail:** sends account-verification and password-reset emails through a private HTTPS relay.

The production API uses environment variables for database access, session signing, allowed frontend origins, email delivery, and secure cookies. Configure these only in the hosting provider's environment settings; never commit their values.

Common backend settings include:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `OI_SESSION_SECRET`
- `OI_ALLOWED_ORIGINS`
- `OI_GMAIL_SCRIPT_URL`
- `OI_GMAIL_SCRIPT_SECRET`
- `OI_PUBLIC_URL`
- `OI_COOKIE_SECURE`

The public frontend does not need private database credentials or the email relay secret. See [docs/PRODUCTION_SETUP.md](docs/PRODUCTION_SETUP.md) for the complete Gmail relay, Render environment, security, Google sign-in, and launch setup.

**Hosting note:** a free API hosting tier may sleep after inactivity. The public landing page can still load, but the first API request after an idle period may take longer.

---

## Account and data security

- New email/password accounts remain unverified until the one-use email link is opened.
- Verification and password-reset links expire after 10 minutes.
- Passwords are stored as salted PBKDF2-HMAC-SHA-256 hashes, not plain text.
- Account tokens are stored as hashes.
- Sessions use a signed HTTP-only cookie.
- A password reset invalidates sessions created with the previous password.
- Verification and reset email requests are rate-limited.
- Student profiles and practice histories are private to the signed-in account.
- Do not commit database files, image caches, passwords, API tokens, shared secrets, or environment files.

For account deletion or privacy requests, use the contact details on the live website. An in-app self-service deletion flow is still on the roadmap.

---

## CI and quality checks

GitHub Actions currently runs:

**Python CI**
- Install Python dependencies
- Compile Python source and tests
- Run the unittest suite, including authentication-security and smoke tests

**Web CI**
- Install locked npm dependencies
- Run the TypeScript project build and Vite production build
- Run ESLint

These workflows check code quality and basic behavior; they do not replace end-to-end browser tests of the complete deployed service.

---

## Contributing

This is an actively developed educational and research project. Bug reports, suggestions, and pull requests are welcome.

Before making a substantial change:

1. Open an issue describing the problem or proposed feature.
2. Explain the intended behavior and any relevant research or data implications.
3. Keep original problem text and source attribution intact.
4. Avoid committing private data, credentials, generated databases, or large runtime files.
5. Include or update tests and documentation where appropriate.

---

## License

There is currently no root-level `LICENSE` file in this repository. A repository license has not yet been selected. Until one is added, do not assume that the project's code or third-party problem content is available for unrestricted reuse. MathNet and contest/booklet materials remain subject to their own licenses and rights.

---

## Author

Created and maintained by [Omar Gadirli](https://github.com/Omerking-AZE).

- Website: [olympiad-intelligence.vercel.app](https://olympiad-intelligence.vercel.app/en)
- GitHub: [Omerking-AZE](https://github.com/Omerking-AZE)
- Contact: [olympiad.intelligence@gmail.com](mailto:olympiad.intelligence@gmail.com)
