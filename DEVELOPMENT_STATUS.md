# Flowt development status

## 2026-12-28 | Nexus release candidate

The empty notes commit 54620e7 has the same tree as f72c807. The voice scenarios branch is included. PR 1 adds local Nexus and mobile workspace switching. Cloudflare Workers Builds runs the Git integration. Preview failed because Wrangler required previews configuration. Check the main deployment separately.

Windows build now uses URL separators for shell files. Only versioned shell assets ignore Vary when matching the precache. User data and remote API responses stay outside that cache.

Passed npm test (50), npm run build (includes typecheck), and the browser-voice-smoke, browser-nexus-links-smoke and browser-offline CJS tests under tests/ using Playwright. Voice uses fixtures. The offline test runs against a local preview or FLOWT_ORIGIN without a trailing slash, using an isolated browser context.

Pending production verification, physical Android and live Gemini. Further work includes voice retention and recovery validation, semantic retrieval, duplicates, graph, reminders, Drive recovery, local Practice history, assessment and retention transfer tests. Preserve existing IndexedDB and loginless access.

## Production follow-up

PR 1 merged as 0e9190e. Verified both home targets on production. Cloudflare redirects /index.html to / with HTTP 307 and offline deep links failed. Cache / directly. Pending voice cleanup now compares IDs in one IndexedDB transaction to avoid stale deletion. Build, 50 tests and local Chromium checks passed including expiry and stale cleanup. Repeat the isolated FLOWT_ORIGIN browser-offline check on each deployment.

## Voice queue

Verified 40d173a offline deep links and search on production. Replaced single pending slot with ID-keyed records while keeping legacy reads. Transcribed originals remain available for 14 days unless discarded. Active and startup cleanup, no audio in JSON. Local build, 50 tests, fake-microphone two-recording offline reload, download and selective deletion passed. Closed browsers cannot run scheduled cleanup.

## Add Nexus reminders, draft recovery, duplicate suggestions and searchable connections

Verified 4488488 on production with simulated audio. Current build, 52 tests, browser draft recovery, graph dismissal, duplicates, calendar controls, JSON restore into a fresh context and search passed locally. English synonyms are limited to a local dictionary. Calendar export is available for closed-app reminders. No automatic removal of duplicates.

## Add optional Drive app-data backups and conflict-safe recovery

63b2a41 verified live on mobile Chromium with offline capture, graph, reminders and restore. Drive grant, upload, list, repeat restore and disconnect passed with simulated Google services. All 52 tests, build and three browser suites passed. Enable Drive API and create a Web OAuth client with authorized JS origin https://flowt.vasnt1808.workers.dev then configure public VITE_GOOGLE_CLIENT_ID at build time or enter the client ID in Import / export. Never configure a client secret. Automatic snapshots require an active authorized Notes session and are opt-in. Real OAuth unverified.

## Learn related search terms from local memory context

a654ac8 live browser checks passed with simulated OAuth and transcription failure/retry. Sparse cosine similarity now finds locally related words with at least three shared context terms. Toggle expansion off for keyword-only search. No external inference. Production build, 53 tests and mobile plus desktop browser suite passed locally.

## Support standalone offline speaking practice and device history downloads

Verified ea7d768 context search on the production URL. Solo audio uses a separate local store with 14-day cleanup and manual deletion. New completed coached results persist locally after server acknowledgment. Older cloud history stays on Supabase. Production build, 53 tests and Playwright solo, archive, recovery and voice checks passed locally.

## Expire server recordings using scheduled Supabase Storage cleanup

89a6835 verified live including solo recording and downloads. Supabase migration and separate authenticated expiry function deployed. Scheduler active every ten minutes. Live manual invocation returned HTTP 200 with zero eligible rows. No production files existed. Synthetic tests cover expired files, denied requests and retry preservation. 54 tests passed. Existing server transcripts remain intact.

## Connect private Nexus recall to Train and add evidence-aware Track playbooks

55 tests, production build and local browser checks passed including saving a correction to Nexus, recall without sending note contents to Gemini, pressure prompts, reflection persistence and score isolation. Self-reports never advance scored reviews. Six stages show the available evidence, with internalisation left unverified. Real Gemini, real Drive OAuth and physical Android still need verification.

## Add timed Remix rounds, evidence-based Replay and recurring speech patterns

Verified 1b74444 playbook and Nexus round trip using production assets and simulated providers. Scheduled Supabase cleanup ran automatically with HTTP 200 at 05:50 UTC. Remix and Replay use local audio and self-comparison. Speech patterns require three comparable observations and at least two low results. Build, 55 tests, local offline browser and voice fixture passed.

## Add goal-based daily workouts and local reading import

92be985 verified on production with live assets and simulated AI. Track offers optional 7, 30 or 90 practice-day targets and 5, 10 or 20 minute routines. Plans count coached days and prioritize due reviews. Nexus extracts text from PDF, Markdown and TXT for offline search and spoken recall. The PDF module and worker add about 1.7 MB uncompressed to the offline shell. No OCR. Production build, 55 tests, synthetic PDF extraction and plan persistence passed locally.

## Add opt-in custom conversation rehearsals and wait for solo storage

78f1fc5 passed full deployed mobile, desktop, PDF, workout, voice and playback fixtures. Supabase flowt-api v16 matches local source and production workspace returned HTTP 200. Added custom pressure roleplay with explicit shared-workspace notice and scenario-aware repeat checks. 56 tests, production build and local Playwright suites passed after fixing a solo playback storage race. No live Gemini audio conversation or physical phone validation yet.

## Expire pending Practice audio without dropping unsaved transcripts

fb2c6db verified against production with isolated mobile and desktop browser contexts. Pending coached recordings now expire after 14 days, including before upload retries. Existing drafts without timestamps start at first migration. Typecheck, build, 57 tests and all three Playwright suites passed locally. Remaining validation includes real Gemini, configured Google OAuth and physical Android. More work remains on unprompted transfer, vocabulary tracking, full history recovery, server manual audio deletion, and long-term mastery evidence.

## Schedule vocabulary practice and distinguish later usage from supplied cues

07528c9 confirmed live on retry. Vocabulary tracks self-rated practice separately from later transcript examples. Earlier turns, prompted phrases and the source exercise are excluded when known. Typecheck/build, 58 tests, voice recovery, vocabulary persistence, offline and link browser checks passed. Production Playwright runs now skip starting local servers.

## Offer unfamiliar full-call challenges and show first-encounter evidence

Production vocabulary and offline recovery checks passed after rollout. A new full-call case excludes scenarios present in loaded history, preserves difficulty and never includes the target skill in its URL. Review evidence excludes matching earlier coach prompts, different scoring conditions and repeats. 59 tests plus build and local Playwright challenge selection passed. Track remains conservative about long-term mastery.

## Practice portability and device diagnostics

Track now offers opt-in offline copies of loaded history, CSV and feedback report downloads. Local microphone check in Settings keeps the sample in memory. Build, 59 tests and offline and voice Playwright checks passed locally. Drive and physical Android testing deferred by owner. Live Gemini still needs a browser with the user key.

## Mobile Studio

Full-width correction and score, one expandable evidence quote, sticky-header clearance, compact Notes navigation, exercise-first Train and highlighted Track recommendation. Zero learner speech excluded from streaks and activity. User confirmed spoken feedback before written mobile assessment. Desktop mic returned no transcript twice, cause unresolved. Build, 59 tests, 6 routes at 6 widths, offline, voice and link suites passed locally.
Train option A. Benchmark beside heading and equal Rehearse, Remix and Solo controls. Six widths, offline interaction, build, unit and simulated voice checks passed.

## Matte studio release

Settings → Themes now offers Light, Charcoal, Black and System. System defaults to Light or Charcoal based on the OS. The browser stores flowt.theme.v1 separately from shared workspace settings. Read retains its own optional paper palettes. Train keeps its full prompts. Use All exercises on mobile to select Skill and Exercise, and the difficulty heading for levels. Daily workout also opens from Train. The catalog, assessment rules and retention schedules are unchanged.

After npm run build, run node tests/browser-themes.cjs in addition to the suites in HANDOVER.md. It uses mocked workspace data and isolated storage. FLOWT_ORIGIN selects the production shell and FLOWT_CAPTURE=1 writes preview screenshots in the parent directory.

## Build follow-up

- Train and Flow share the input chosen in Settings → Device check. Live practice shows microphone levels, delayed captions and stalled input separately. The mocked WebSocket test checks nonzero PCM.
- Read supports saving selections or passages to Notes, then opening local Train recall. No book text is sent during this flow.
- Settings → Backup and restore exports a private unencrypted JSON file. Notes, Read, loaded practice history, reviews and Solo entries are included. Local audio is optional. Never share the file publicly. Pending drafts, server audio, original files, keys and settings are excluded. Merge validates before writing and can be retried across independent browser stores.
- Provider branding is confined to API key management. Service identifiers remain unchanged for compatibility.
- Daily workout now phases the saved 7, 30 or 90 day plan around baseline, recent feedback and pressure. The graph can show related concept pairs. Fresh call evidence remains separate from real-world mastery. The six-check schedule plus three successful first encounters spanning two weeks is a product heuristic.
- Remaining verification includes hardware microphone, live speech and assessment reliability. Review the existing shared backend warning in supabase/README.md before external use.

## Library and continuous reading release

Flow is the speaking track at /studio/train. Train is the call simulator at /studio/flow. Keep IDs unchanged for history. Library replaces Home in Notes. Links, bookmarks, books and favourites are filters. The Notes Read tab shares the existing shelf. Installed-app shares open a draft for review. Original book files are not archived. Notes backups contain book references, and restoring books requires the device backup.

Read now scrolls through the book, shows temporary progress, and loads the next audio passage while the current one plays. Definitions use WordNet bundles generated by prebuild and predev. Test the new browser-library.cjs in addition to the existing suites. Local build and 64 unit tests passed. Browser coverage includes six widths, simulated share submission, retention of favourites, graph, themes, offline recovery, dictionary selection, book scrolling, simulated playback and voice reconnect. The simulated transition had no measurable gap with a 350 ms response delay. This does not establish real network performance. Physical device sharing and live narration timing remain unverified.
