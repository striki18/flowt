# Flowt independent backend

Flowt Studio uses the dedicated Supabase database and a private Edge Function,
`flowt-api`. The frontend is a Vite/React application. There is no Base44 dependency.

## First-time setup

1. Apply the two migrations in `supabase/migrations` in timestamp order to a
   **dedicated Flowt project**. The project's applied versions must match the
   files in Git. Do not reapply a migration to an already-migrated database.
2. Deploy `supabase/functions/flowt-api/index.ts` as `flowt-api`. The function
   uses its own owner-device authorization, so `verify_jwt = false` is intentional.
   It refuses every data and AI request unless the owner secret is configured
   and verified first.
3. In the Supabase project's Edge Functions > Secrets, add:
   - `GEMINI_API_KEY`: your Google AI Studio API key, from a free-tier project.
   - `FLOWT_DEVICE_KEY`: a separate, high-entropy random device key (at least 32
     characters; use a password manager, `openssl rand -hex 32`, or Studio
     Settings' Generate a device key button). Keep it privately.
4. Run `npm ci && npm run dev` for local development, or host the
   frontend on **Cloudflare Pages Free**. Connect GitHub, grant access to
   only the Flowt repository, and import the repository with these settings:
   - Production branch: `main`
   - Framework preset: React (Vite)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: repository root (leave blank)
   The committed `.node-version` pins a compatible Node.js version.
   Cloudflare Pages automatically serves the SPA for unmatched URLs, including
   direct Studio links. Both public and private GitHub repositories work.
   The public API endpoint defaults to the existing Flowt project; to use a
   different dedicated project, set `VITE_FLOWT_API_URL` as described by
   `.env.example`. Only a publishable key may use
   `VITE_SUPABASE_PUBLISHABLE_KEY`, if needed. Do not set private secrets in
   Cloudflare build variables.
5. Open Studio > Settings, enter the same **device key**, and unlock once.
   The browser remembers the device key; disconnecting removes it locally.
   The Gemini API key and the Supabase secret/service role key must never be
   entered into the frontend, committed, or pasted into a chat.

## Runtime behavior

- Gemini Live 1 (`gemini-live-1`) supplies genuine conversational audio,
  learner/coach captions and roleplay. A one-use, time-limited Gemini token
  is minted by the backend; no permanent Gemini key is exposed.
- Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`) evaluates the actual
  transcript and optional microphone-only recording. Each score requires
  a verbatim excerpt from the learner's transcript; unavailable dimensions
  are omitted. Insufficient evidence or model errors produce an unscored
  history entry, not a simulated score. No paid models or automatic
  provider fallbacks are configured. The user's AI Studio account must
  remain on the free tier to avoid charges; quota still applies.
- Recordings are optional and stored in the private `flowt-recordings`
  bucket. The test API accepts recordings up to 8 MB per session; playback
  uses an owner-authorized five-minute signed URL. Live sessions expire
  after at most 20 minutes; the browser pauses when hidden. Android
  screen-locked/background audio and automatic session resumption are not
  implemented yet.
- The eight RLS-protected tables are writable only by the trusted service
  role. The two RPC functions atomically finalize sessions and replace
  tool usage. Both RPCs are security-invoker and executable only by the
  service role. No direct browser table access or storage policies exist.
- Free-tier Gemini data can be used by Google to improve its products.
  Do not speak confidential customer details into practice sessions.
- The cloud workspace starts empty. Old Base44 history and simulated
  local scores are not automatically imported. The current cloud history
  view loads the latest 500 completed attempts. A cloud deletion UI and
  cross-session coaching memory are future features.

## Verification

`npm test` exercises API authorization, session creation, token scope, quota
rejection, evidence validation and unscored outcomes using local test doubles
only. `npm exec tsc -- --noEmit` and `npm run build` verify the frontend.

After setting secrets, test a real Train drill and Flow call on the target
device, confirm captions, audio playback, saved score and persistence after
refresh, and verify the database rows without exposing transcript contents.
Passing mock tests and an active Edge Function is not proof of a live Gemini
session; the owner's key and actual device must be tested.
