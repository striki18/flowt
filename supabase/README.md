# Flowt independent backend

Flowt Studio uses the dedicated Supabase database and a private Edge Function,
`flowt-api`. The frontend is a Vite/React application. There is no Base44 dependency.

**Access:** This single-user test deployment has no login or device-key gate.
Anyone who knows the public URL can view all practice history, change settings,
access stored recordings, and start sessions using any Gemini key stored in that visitor’s browser.
Do not use it for confidential material.

## First-time setup

1. Apply the migrations in `supabase/migrations` in timestamp order to a
   **dedicated Flowt project**. The project's applied versions must match the
   files in Git. Do not reapply a migration to an already-migrated database.
2. Deploy `supabase/functions/flowt-api/index.ts` as `flowt-api`. The function
   has no authentication, so `verify_jwt = false` is intentional for this
   explicitly public test deployment.
3. Connect GitHub repository `striki18/flowt` to Cloudflare Workers Free. Build with `npm run build` and deploy with `npx wrangler deploy`; `wrangler.jsonc` serves `./dist` as a single-page app. The site is at `https://flowt.vasnt1808.workers.dev/`.
4. Open Studio Settings on your device and save your Google AI Studio Gemini key. It is kept in that browser's local storage and sent over HTTPS to the Supabase function only for practice and assessment. It is not stored in Supabase. Never commit the key or paste it into chat. Clearing browser storage removes it.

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
- A socket disconnect pauses the active clock and recording. Flowt attempts one automatic replacement connection (or a manual retry) using the same session ID and bounded prior transcript context. This is context-based continuation, not Gemini session-resumption telemetry.
- Finished but unsaved attempts are stored with their microphone Blob and transcript in device-local IndexedDB until the backend acknowledges the same session. Leaving an unfinished live session still discards it.
- Recordings are optional and stored in the private `flowt-recordings`
  bucket. The test API accepts recordings up to 8 MB per session; playback
  uses an owner-authorized five-minute signed URL. Live practice is capped at 20 active minutes. Flowt tries to restore a screen wake lock when the page becomes visible. Android locked-screen/background microphone behaviour still needs physical-device testing.
- The eight RLS-protected tables are writable only by the trusted service
  role, but the public Edge Function can operate on them for any visitor. The two RPC functions atomically finalize sessions and replace
  tool usage. Both RPCs are security-invoker and executable only by the
  service role. No direct browser table access or storage policies exist.
- Free-tier Gemini data can be used by Google to improve its products.
  Do not speak confidential customer details into practice sessions.
- The cloud workspace starts empty. Old Base44 history and simulated
  local scores are not automatically imported. The current cloud history
  view loads the latest 500 completed attempts. A cloud deletion UI and
  cross-session coaching memory are future features.

## Verification

`npm test` exercises session creation, token scope, quota
rejection, evidence validation and unscored outcomes using local test doubles
only. `npm exec tsc -- --noEmit` and `npm run build` verify the frontend. Install the test browser with `npx playwright install chromium`, then run `npm run test:browser` for a mobile-viewport integration test with a real browser microphone test source, mocked Gemini WebSocket and mocked Supabase. It forces a disconnect, a failed save, reload and retry; no external API usage or actual practice data is involved.

After setting secrets, test a real Train drill and Flow call on the target
device, confirm captions, audio playback, saved score and persistence after
refresh, and verify the database rows without exposing transcript contents.
The regression suite also checks that zero-duration or short benchmark attempts stay unscored, invalid evidence is discarded, and comparisons never mix mismatched scenarios, difficulty, rubric, model or evidence coverage. `npm run typecheck` runs automatically before the production build.

Passing mock tests and an active Edge Function is not proof of a live Gemini
session; the configured Gemini key and actual device must be tested.


## Buyer scenarios

All 15 buyers and 40 existing scenarios have individually authored fictional
behaviour profiles (scenario version `flowt-scenario-v2`), including buying
authority, constraints, discovery-dependent facts, objections, next-step
criteria and exit conditions. The user preview does not display the private
brief. It is included in the live model's context, not a security boundary.
Full calls stay in buyer character; opener and objection drills include
brief coaching between attempts. The model may decline an unsuitable call;
the outcome is not scripted. These are instructions to Gemini, not a
guarantee of actual model behaviour. Older attempts remain in history but
do not unlock difficulty or comparison results for revised scenarios.
A comparable repeat retains the original scenario version and difficulty.
Tests validate all 120 scenario-mode combinations without calling Gemini.

## Spaced practice (initial implementation)

Track computes a review queue from current, evidence-backed scores below 7/10.
It schedules a comparable repeat, then 1, 3, 7, 14 and 30 days after successful
reviews. Repeat checks retain the same track, task, mode, scenario version,
difficulty, rubric, assessment model and audio evidence availability. Retakes
before the due time do not advance the interval; a weak retake resets the
sequence. The correction stays behind an optional recall prompt. A strong
result on another task is shown separately, never counted as a comparable
improvement or proof of real-world automatic application.

No new database or provider calls are required. The queue currently derives from
the most recent 500 saved results; durable review plans beyond that history,
validated unaided-recall measures and real-world transfer are future work.
The review pass target and intervals are product heuristics, not calibrated
scientific evidence of mastery.

### Train: Clear expression and Negotiation

Clear expression adds eight semantic communication drills (point-first, simplifying, organizing thoughts, direct answers, opinions, grammar, precision and audience adaptation), separate from acoustic articulation. Negotiation adds ten targeted exercises including preparation and nine counterpart roleplays. The Edge Function defines per-exercise criteria, minimum evidence and coaching instructions, including private counterpart constraints and conditional agreements. The existing evidence-backed scoring, comparison and retention system applies; negotiation outcome feedback is a simulated transcript-based judgment, not a verified real transaction. No schema migration is required. Real Gemini coaching and scoring for the new drills have not yet been validated.
