# Weekly Challenge and AI Solution Review

## Current MVP behavior

- One deterministic problem from the existing problem bank is selected for each UTC week.
- Signed-in students can submit a written solution for any problem in the bank.
- A submission may include an optional HTTPS YouTube or Vimeo video link.
- Submissions are private to the student by default.
- The AI result is a provisional 0–100 practice score with step labels, strengths, improvements, and a next hint.
- AI scores do not automatically change the existing skill/Elo rating.
- The API limits each account to five solution submissions per rolling 24 hours.

## Enable AI grading on the Render backend

The backend uses Vercel AI Gateway's OpenAI-compatible Chat Completions endpoint.

In the Render service environment, add:

- `AI_GATEWAY_API_KEY`: the private AI Gateway API key.
- `OI_AI_MODEL` (optional): model identifier; defaults to `openai/gpt-4o-mini`.

Do not commit API keys to GitHub or place them in frontend/Vercel public environment variables. Keep the key only in the backend service's private environment. Redeploy the Render API after adding it.

Without the key, solution submissions are still saved privately, but the AI review status remains `awaiting_ai_setup`.

## Video files and public sharing

The current MVP accepts a video URL from YouTube or Vimeo; it does not upload raw video files. Do not store large video binaries in Turso or the Render application filesystem. Before enabling direct uploads or a public solution gallery, configure durable object storage, upload size/type limits, abuse reporting, and an administrator moderation queue. Student submissions remain private until a later moderated sharing feature is implemented.
