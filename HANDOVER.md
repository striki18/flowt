# Flowt + Nexus | Teammate handover

## Start here

Resume from [main](https://github.com/striki18/flowt/tree/main). The last application change at handoff is 34a479f. The local branch fix/nexus-voice tracks origin/main. Start a fresh branch from current main. The empty notes marker 54620e7 is historical. Do not revert to it. DEVELOPMENT_STATUS.md is a chronological engineering log whose earlier pending items can be stale.

[Production](https://flowt.vasnt1808.workers.dev/studio/train) uses Cloudflare Workers Builds from GitHub main. Routes under /studio are train, flow, read, tools, track, settings and notes. Read is third in the main navigation. Notes is the other workspace. This is a React 19, TypeScript and Vite project with Tailwind, IndexedDB, a generated service worker and a separate Supabase backend. There is no Base44 runtime dependency.

**Privacy risk before wider use.** See supabase/README.md. This is a shared test workspace without a login gate. Treat practice history, settings and server recordings as accessible to other visitors. Use synthetic material. Do not put credentials, private notes or recordings in Git, screenshots or test fixtures. Prioritise access control and per-user isolation before inviting more users. Preserve existing loginless access for the owner until a migration is agreed. Notes and Read libraries use browser storage. Clearing site data can erase them. Never use the owner's real browser profile for destructive tests.

## What shipped

- 05b7436 and 9093b86. Train has Benchmark next to the heading and Rehearse, Remix and Solo in one row. Keep this owner-selected layout. Online navigation now requests current HTML with cached fallback. New workers activate after precaching. The old cache-first worker could keep showing stale screens. See scripts/build-offline.mjs, public/_headers and src/main.tsx.
- 6b9b8e1. Removed the spoken practice shortcut from Notes per owner request. Voice-note capture remains. Two memories can connect via two shared topics or one qualifying word in both titles. Links can be manual or dismissed. Search also uses synonyms and local co-occurrence. Graph matching is separate from search.
- a483d93. Read accepts pasted text, compatible public HTTPS articles, PDF, EPUB, TXT and Markdown. It saves extracted passages, position, bookmarks and preferences locally. Listen uses browser voices. Read aloud records up to 90 seconds, optionally follows English words through browser speech recognition and sends the passage and audio directly to Gemini for review. Track displays the latest 100 local reading reviews separately from scored practice.
- 34a479f. One small usability change explains PDF text selection and EPUB locks. A PDF without readable text now suggests creating a searchable copy with OCR. The regression test imports a blank PDF and then successfully opens a valid one. No OCR engine was added. No Supabase changes were needed.

## Source map and remaining work

All filenames below are under src/studio unless noted.

1. **Train and Flow.** practice.tsx, catalog.ts, train-library.tsx, scenario-depth.ts, solo.tsx and workouts.tsx cover 49 exercises, benchmark, level progression, Remix, Replay, custom rehearsals, pressure drills, buyer scenarios, unfamiliar challenges, offline Solo and daily workouts. Improve mobile information hierarchy and baseline-driven multiweek planning. Validate negotiation realism, audience adaptation and progression across multiple sessions.
2. **Voice and assessment.** gemini.ts, services.ts, practice-drafts.ts, practice-local.ts, device-check.tsx and supabase/functions/flowt-api/index.ts. The owner confirmed immediate spoken coaching followed by a written mobile score. Desktop produced zero learner captions twice despite speech. Reproduce with Settings microphone playback first, then inspect input activity, sent audio frames, caption events and final transcript separately. Do not log keys or audio. Test interruptions, long sessions, reconnect and assessment consistency. Keep insufficient evidence out of scores and streaks. Do not discard unsaved attempts or regenerate session IDs on retry.
3. **Retention and Track.** retention.ts, comparison.ts, review-panel.tsx, workouts.tsx and pages.tsx. Review intervals are 0, 1, 3, 7, 14 and 30 days. Recall, explanation and missions include self-report. Comparable scored checks, different-task observations and vocabulary examples have separate evidence rules. The six stages are Introduced, Understood, Recalled, Applied, Transferred and Internalised. The last stage deliberately remains unproven. Add repeated unprompted evidence across time and unfamiliar conditions, stronger hidden tests and longitudinal reporting. Avoid counting coached repetition as mastery.
4. **Notes.** notes.tsx, nexus-store.ts, nexus-search.ts, nexus-link-extraction.ts, nexus-reminders.ts, nexus-voice.ts and nexus-drive.tsx. Local capture, offline voice queue, retry, search, duplicates, graph, reminders and backup work. Improve semantic suggestions and graph exploration. JSON merges items and edges, preserves conflicts as copies and can restore saved page text. Original Notes JSON and browser bookmark HTML are accepted. Download original Notes only retrieves legacy data. Backup excludes raw audio, original attachments, Read books and practice history. Never advise clearing storage to refresh the app.
5. **Read.** reader.tsx, reading.ts and epub.ts. Files up to 20 MB, 400 PDF pages, 3 million extracted characters and a 24 MB expanded EPUB document budget. URL capture uses browser CORS, public HTTPS HTML and at most 30,000 article characters. Blocked pages require paste. No scanned-image OCR, original page rendering, protected ebook support or chapter navigation. Test actual Gemini pronunciation feedback, voice availability and word tracking. Next integrate selected passages into Notes and opt-in practice without sending private text automatically. Add annotations, vocabulary and bookshelf export.
6. **Data ownership.** Track has CSV, reports and optional offline history copies. A unified restore across features and manual server audio deletion remain open. Check existing migrations and scheduled expiry before changing retention. Frontend deployment does not deploy Supabase functions or migrations. Read supabase/README.md before touching either. Google Drive live OAuth and physical Android testing are explicitly deferred by the owner.

## Reproduce checks

Use the repo root. The project pins Node 22.16.0. The handoff workstation ran Node 24.18.0. On a fresh clone install dependencies and Chromium first.

~~~powershell
npm ci
npx playwright install chromium
npm test
npm run build
node tests/browser-layout.cjs
node tests/browser-nexus-links-smoke.cjs
node tests/browser-offline.cjs
node tests/browser-voice-smoke.cjs
~~~

Build includes type checking, Vite and generation of dist/sw.js. Run browser suites sequentially on default ports. They start their own previews. Check exit codes individually. Local checks passed at 34a479f with 60 unit tests and all four browser suites. Vite warned about large chunks and future config-loader compatibility. Browser tests use isolated profiles and synthetic inputs. Voice tests mock external services. URL import uses a controlled test article. No claim of live provider quality follows from these tests.

## Release procedure

Review git status and diff, commit scoped work and push the reviewed change to main via the agreed workflow. Wait for Cloudflare. Compare the hashed JavaScript filename in dist/sw.js with live /sw.js and /studio/train HTML. Do not compare the entire cache identifier across operating systems. Confirm the release before reporting it live.

~~~powershell
$env:FLOWT_ORIGIN='https://flowt.vasnt1808.workers.dev'
node tests/browser-layout.cjs
node tests/browser-offline.cjs
node tests/browser-voice-smoke.cjs
Remove-Item Env:FLOWT_ORIGIN
~~~

The Nexus link suite is local-only. Layout checks cover 320, 360, 390, 430, 768 and 1280 CSS pixels. Check Train shortcuts, Read as the third tab, offline reopen and successful recovery after failed imports. Distinguish production bundle tests from actual live Gemini or backend tests. Check git fetch origin main, git status -sb and git rev-parse HEAD origin/main before handing off.

## Suggested next session

The owner paused for credits. No additional feature was authorised for this checkpoint. Resume with a small scoped change and verify it before proceeding. Recommended first investigation is the desktop microphone issue. Then simplify mobile feedback, strengthen assessment and retention evidence, connect Read, Notes and practice, and finish portable backups. Preserve the third Read tab and avoid bringing spoken practice back into Notes. Report what shipped, what was simulated and what still needs a person.
