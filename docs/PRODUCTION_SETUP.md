# Production setup — account emails and hosting

This document contains the production configuration required for the account verification and password reset features. Do not commit real email credentials or API keys to Git.

## 1. Configure transactional email on Render

The account system sends verification and password-reset messages through SMTP. Use a transactional email provider with a verified sender address/domain. In the Render dashboard, open the Olympiad Intelligence API service and add these environment variables:

| Variable | Example / purpose |
| --- | --- |
| `OI_SMTP_HOST` | SMTP hostname supplied by your provider |
| `OI_SMTP_PORT` | `587` for STARTTLS or `465` for implicit TLS |
| `OI_SMTP_USERNAME` | SMTP username supplied by your provider |
| `OI_SMTP_PASSWORD` | SMTP password / provider credential |
| `OI_SMTP_FROM` | Verified sender email address |
| `OI_SMTP_FROM_NAME` | `Olympiad Intelligence` |
| `OI_SMTP_USE_SSL` | `0` for port 587, `1` for port 465 |
| `OI_SMTP_STARTTLS` | `1` for port 587 |
| `OI_PUBLIC_URL` | `https://olympiad-intelligence.vercel.app` |
| `OI_COOKIE_SECURE` | `1` because the production site uses HTTPS |

Keep the existing `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `OI_SESSION_SECRET`, and `OI_ALLOWED_ORIGINS` settings. Make sure `OI_ALLOWED_ORIGINS` includes the deployed Vercel origin. Do not replace a working value without checking it first.

After adding the values, save the environment and let Render restart the API service. Test with an email address you control: sign up, open the verification email, sign in, request a password reset, and use the reset link.

**Until SMTP is configured, new registrations intentionally return an email-configuration error.** This prevents users from creating accounts that cannot be verified. Password recovery and verification resend also need the same mail configuration.

## 2. Account security behaviour

- New accounts are created as unverified and cannot sign in until they open the one-use email verification link.
- Verification links expire after 30 minutes.
- Password reset links expire after 60 minutes and can only be used once.
- Only hashes of account tokens are stored in the database.
- Passwords continue to be stored as salted PBKDF2-HMAC-SHA-256 hashes, never as plain text.
- A password reset increments the account session version, which invalidates sessions created with the previous password.
- Verification and reset email requests are limited to three token requests per account and purpose per hour.
- Existing accounts are migrated as verified so their owners do not lose access after the database migration.

## 3. Always-on backend hosting

The public landing page is served by Vercel and no longer needs to wait for the API. The private workspace still uses the Render API and Turso database.

A free API service may sleep when idle, so the first sign-in or data request after an idle period can be delayed. For a consistently responsive product, choose an always-on backend plan or move the API to another host that does not suspend idle services.

This repository change does not upgrade a hosting plan or create a paid service. Review the current provider pricing and approve any recurring cost in the hosting dashboard before changing plans. Do not use artificial keep-alive traffic as a substitute for a proper always-on plan.

## 4. Legal pages before a public launch

The website now includes draft Privacy Policy and Terms of Service sections. They describe the current data model and educational purpose, but they are not legal advice or a determination that the service complies with every country's requirements.

Before inviting a broad public audience:
1. Add the project owner's public contact details.
2. Decide how users can request account/data deletion and implement that route.
3. Review the policy and terms for the countries where the service will be offered, especially because students may be minors.
4. Revisit the text whenever data collection, analytics, advertising, payments, or hosting providers change.

## 5. SEO files

The web build includes canonical and Open Graph metadata, a SoftwareApplication structured-data description, a robots file, and a sitemap. The legal and FAQ material currently lives as sections on the public homepage, so the sitemap intentionally lists the homepage only.
