# Production setup — account emails and hosting

This document contains the production configuration required for account verification and password reset. Never commit API keys, email credentials, or other secrets to Git.

## 1. Configure transactional email with Resend

Render Free blocks outbound SMTP ports 25, 465, and 587. Olympiad Intelligence therefore sends account emails through the Resend REST API over HTTPS (port 443).

### Important sender requirement

A Resend API key and a verified sending domain are both needed for real users. The shared `onboarding@resend.dev` sender is only for testing and can deliver only to the email address used for the Resend account. It is not suitable for general registration or password recovery.

Use a domain that you or your parent/guardian control. Add it in the Resend dashboard, then publish the exact DNS records Resend provides (including DKIM and SPF-related records) at the domain's DNS provider. Wait until Resend marks the domain as verified. Choose a sender address on that verified domain, for example `no-reply@mail.example.org` if `mail.example.org` is the domain/subdomain you verified.

Do not use a Gmail address such as `olympiad.intelligence@gmail.com` as the sender for this API integration. Gmail's domain is not yours to authenticate. Do not attempt to send from `vercel.app` either; that domain is controlled by the hosting provider.

### Render environment variables

Open the Olympiad Intelligence API service in Render → Environment and add:

| Variable | Value |
| --- | --- |
| `OI_EMAIL_API_KEY` | Resend API key (keep it secret; use a sending-only key if available) |
| `OI_EMAIL_FROM` | Verified sender address on your domain, e.g. `no-reply@mail.example.org` |
| `OI_EMAIL_FROM_NAME` | `Olympiad Intelligence` |
| `OI_PUBLIC_URL` | `https://olympiad-intelligence.vercel.app` |
| `OI_COOKIE_SECURE` | `1` |

Keep the existing `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `OI_SESSION_SECRET`, and `OI_ALLOWED_ORIGINS` values unchanged. The old `OI_SMTP_*` variables are no longer used after this change and can be removed from Render once the API deployment is active.

Save the environment and let Render restart the API service. Do not paste the API key into chat, GitHub, source code, screenshots, or a `VITE_*` variable; it must exist only in the backend environment.

### Safe test sequence

1. First send a test email from Resend to the inbox associated with the Resend account using its test sender, if needed.
2. Verify your own sending domain in Resend and configure `OI_EMAIL_FROM` to an address on that domain.
3. In the live Olympiad Intelligence site, open Login → Resend verification email for an account that was created but remains unverified.
4. Verify the received link. Then sign in and test Forgot password with the same verified account.
5. Do not create a second account with the same email address; the earlier incomplete signup already created the account record.

Until the Resend API key and verified sender are configured, new registrations and account email actions remain unavailable. This is intentional: users must not be left with accounts that cannot be verified.

## 2. Account security behaviour

- New accounts are created as unverified and cannot sign in until they open the one-use email verification link.
- Verification links expire after 30 minutes.
- Password reset links expire after 60 minutes and can only be used once.
- Only hashes of account tokens are stored in the database.
- Passwords continue to be stored as salted PBKDF2-HMAC-SHA-256 password hashes, never as plain text.
- A password reset increments the account session version, invalidating sessions created with the previous password.
- Verification and reset email requests are limited to three token requests per account and purpose per hour.
- Existing accounts are migrated as verified so their owners do not lose access after the account-security migration.

## 3. Always-on backend hosting

The public landing page is served by Vercel and does not need to wait for the API. The private workspace still uses the Render API and Turso database.

A free API service may sleep when idle, so the first sign-in or data request after an idle period can be delayed. For a consistently responsive product, choose an always-on backend plan or move the API to another host that does not suspend idle services.

This repository change does not upgrade a hosting plan or create a paid service. Review provider pricing with a parent/guardian before changing plans or purchasing a domain. Do not use artificial keep-alive traffic as a substitute for a proper always-on plan.

## 4. Legal pages before a public launch

The website includes draft Privacy Policy and Terms of Service sections. They describe the current data model and educational purpose, but they are not legal advice or a determination that the service complies with every country's requirements.

Before inviting a broad public audience:
1. Add the project owner's public contact details.
2. Decide how users can request account/data deletion and implement that route.
3. Review the policy and terms for the countries where the service will be offered, especially because students may be minors.
4. Revisit the text whenever data collection, analytics, advertising, payments, or hosting providers change.

## 5. SEO files

The web build includes canonical and Open Graph metadata, a SoftwareApplication structured-data description, a robots file, and a sitemap. The legal and FAQ material currently lives as sections on the public homepage, so the sitemap intentionally lists the homepage only.
