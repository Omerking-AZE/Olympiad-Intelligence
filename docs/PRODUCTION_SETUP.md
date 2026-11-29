# Production setup — Gmail verification and password recovery

This guide configures account verification and password-reset email using a Gmail account, Google Apps Script, and HTTPS. It does not require buying a custom domain. Never commit passwords, webhook secrets, or other credentials to Git.

## 1. How the free email relay works

Render Free blocks outbound SMTP ports 25, 465, and 587. The Olympiad Intelligence API therefore sends a small HTTPS request to a Google Apps Script Web App. That script calls Google's MailApp service and sends the message from the Gmail account that owns/deploys the script.

The public website stays at `https://olympiad-intelligence.vercel.app`. The email sender can remain `olympiad.intelligence@gmail.com`, provided that account owns and deploys the Apps Script.

For a consumer Gmail account, Google currently lists a quota of 100 email recipients per day for Apps Script mail services. Quotas may change and sending may stop temporarily after the limit is reached. This is a small-project option, not a bulk-email service.

## 2. Create the Gmail relay

Use the Gmail account that should appear as the sender. With a parent/guardian's help where needed:

1. Open [Google Apps Script](https://script.google.com/home) and create a new project named `Olympiad Intelligence Email Relay`.
2. Replace the default contents of `Code.gs` with the contents of [google_apps_script/Code.gs](../google_apps_script/Code.gs) from this repository.
3. In Project Settings, enable **Show "appsscript.json" manifest file in editor**. Open `appsscript.json` and replace its contents with [google_apps_script/appsscript.json](../google_apps_script/appsscript.json) from this repository. Save the project.
4. Generate a long random shared secret in your terminal:
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```
   Keep that value private. Do not paste it into chat, GitHub, or screenshots.
5. In Apps Script, open **Project Settings → Script Properties → Add script property**. Set the property name to `OI_WEBHOOK_SECRET` and its value to the generated secret. Save it.
6. Click **Deploy → New deployment**. Select **Web app**. Set **Execute as** to **Me** (the Gmail account that should send the email), and **Who has access** to **Anyone** (anonymous access, because Render will call it server-to-server). Authorize the script when Google asks.
7. Deploy and copy the Web app URL. It should start with `https://script.google.com/macros/s/` and end with `/exec`.

If Google does not offer the **Anyone** access setting for the account, do not try to bypass that restriction. Ask a parent/guardian to help check the account's allowed deployment options. The Render API cannot call a web app that requires an interactive Google sign-in.

## 3. Configure Render

Open the Olympiad Intelligence API service in Render → Environment. Add:

| Variable | Value |
| --- | --- |
| `OI_GMAIL_SCRIPT_URL` | The deployed Apps Script Web app URL ending in `/exec` |
| `OI_GMAIL_SCRIPT_SECRET` | The same random secret stored as `OI_WEBHOOK_SECRET` in Apps Script |
| `OI_PUBLIC_URL` | `https://olympiad-intelligence.vercel.app` |
| `OI_COOKIE_SECURE` | `1` |

Keep the existing `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `OI_SESSION_SECRET`, and `OI_ALLOWED_ORIGINS` values unchanged. The previous `OI_EMAIL_API_KEY`, `OI_EMAIL_FROM`, `OI_EMAIL_FROM_NAME`, and `OI_SMTP_*` settings are not used by this Gmail Apps Script integration and can be removed after the new API deployment is active.

The webhook secret must be stored only in Apps Script Script Properties and the Render backend environment. Never put it in frontend code, a `VITE_*` variable, Git, a public document, or a screenshot. The public Apps Script URL alone is not enough to send mail; the script checks the shared secret before sending.

Save the environment and let Render restart the API service.


## 4. Add Google sign-in (free)

Google sign-in uses Google Identity Services. The browser receives a signed Google ID token, and the Render API verifies it before creating a local session. No Google client secret, paid API, Firebase plan, or extra mail service is needed for this authentication flow.

1. In [Google Cloud Console](https://console.cloud.google.com/), create/select a project and open **Google Auth Platform**.
2. Configure the audience as **External**. While the app is in **Testing**, add the Google accounts that should be allowed to sign in under **Test users**.
3. Open **Clients → Create client → Web application**.
4. Under **Authorized JavaScript origins**, add exactly:
   `https://olympiad-intelligence.vercel.app`
   No redirect URI is needed for this Google Identity Services ID-token flow.
5. Copy the Web client **Client ID**. Do not add a client secret to the website.
6. In Render → the Olympiad Intelligence API service → **Environment**, add:
   `OI_GOOGLE_CLIENT_ID` = the Web client ID ending in `.apps.googleusercontent.com`.
7. Save the variable and let Render restart. The website reads the public client ID from the API; no Vercel environment variable is required.

**Current project setting:** Google authentication is intentionally disabled in the website for now. Do not add `OI_GOOGLE_CLIENT_ID` or configure Google Cloud yet. The feature code and backend route stay in the repository, but the frontend does not show Google buttons, load Google's script, or make a Google-config request. When you decide to activate it later, change `GOOGLE_AUTH_UI_ENABLED` to `true` in `web/src/AuthApp.tsx`, then complete the steps above.

Google's signed identity is used only for sign-in. Olympiad Intelligence does not request access to Gmail, Drive, or other Google account content. Automatic email verification is accepted only for Gmail addresses and Google Workspace accounts when Google asserts `email_verified=true` and includes its signed `hd` (hosted-domain) claim. Other Google Accounts that use third-party email addresses should use the regular email verification flow.

**Important limitation with the free `vercel.app` address:** Google requires proof that you own the app's domains for production brand verification. A shared `vercel.app` subdomain is not a domain you own. The no-custom-domain route can therefore be tested in Google's **Testing** mode with up to 100 added test users, but this is not a verified public sign-in rollout for everyone. Each test user's authorization expires seven days after consent, so this mode is suitable for development and a small known test group rather than a permanent public login system. To remove that restriction later, use a domain you control and complete Google's brand verification. See [Google's domain and production verification policy](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance).

## 5. Test the account that was already created

The earlier incomplete sign-up already created an unverified account record. Do not register the same email address again.

After the Apps Script relay is deployed, Render variables are saved, and the updated backend is deployed:

1. Open Olympiad Intelligence → **Login**.
2. Choose **Resend verification email** and enter the email address used for the incomplete sign-up.
3. Check Inbox and Spam/Junk for a message from the Gmail account that owns the Apps Script.
4. Open the verification link. Then sign in.
5. Test **Forgot password?** using the verified account.

If delivery fails, open the Apps Script project → **Executions** and inspect the latest run. Do not share the shared secret or any email link containing a verification/reset token.

New sign-ups remain unavailable until both Apps Script and Render are configured. This prevents creating accounts that cannot be verified.

## 6. Account security behaviour

- New accounts are created as unverified and cannot sign in until they open the one-use email verification link.
- Verification links expire after 10 minutes.
- Password reset links expire after 10 minutes and can only be used once.
- Only hashes of account tokens are stored in the database.
- Passwords continue to be stored as salted PBKDF2-HMAC-SHA-256 password hashes, never as plain text.
- A password reset increments the account session version, invalidating sessions created with the previous password.
- Verification and reset email requests are limited to three token requests per account and purpose per hour.
- Existing accounts are migrated as verified so their owners do not lose access after the account-security migration.

## 7. Always-on backend hosting

The public landing page is served by Vercel and does not need to wait for the API. The private workspace still uses the Render API and Turso database.

A free API service may sleep when idle, so the first sign-in or data request after an idle period can be delayed. This repository change does not upgrade a hosting plan or create a paid service. Do not use artificial keep-alive traffic as a substitute for a proper always-on plan.

## 7. Legal pages before a public launch

The website includes draft Privacy Policy and Terms of Service sections. They describe the current data model and educational purpose, but they are not legal advice or a determination that the service complies with every country's requirements.

Before inviting a broad public audience:
1. Add the project owner's public contact details.
2. Decide how users can request account/data deletion and implement that route.
3. Review the policy and terms for the countries where the service will be offered, especially because students may be minors.
4. Revisit the text whenever data collection, analytics, advertising, payments, or hosting providers change.

## 8. SEO files

The web build includes canonical and Open Graph metadata, a SoftwareApplication structured-data description, a robots file, and a sitemap. The legal and FAQ material currently lives as sections on the public homepage, so the sitemap intentionally lists the homepage only.
