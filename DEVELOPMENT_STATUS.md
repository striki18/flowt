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
