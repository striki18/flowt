# Flowt independent backend

This migration establishes the cloud data model for the existing Flowt Studio
without any Base44 dependency. It intentionally creates no practice sessions or
sample scores. The Figma frontend still uses its local simulated mode until the
real backend integration is wired and tested.

## Target project

Use a dedicated Flowt Supabase project. Never run this migration against
another existing application. Review the migration
and verify the target project ID before applying it.

## Security during personal-use testing

- All eight application tables have RLS enabled; browser-facing roles have no
  direct table privileges. The trusted backend uses the server-only Supabase
  secret key. A public GitHub repository or a public publishable browser key
  must not grant access to the private workspace.
- Initial testing can remain loginless in a local or private development
  environment. Do not deploy an unrestricted public endpoint that uses the
  owner's Gemini API key or accesses private recordings.
- Configure the Gemini API key as a server-side secret in the eventual runtime.
  Never commit it, put it in a `VITE_` variable, store it as public settings,
  log it, or include it in frontend responses. No credentials are needed in
  this migration.
- Recordings live in the non-public `flowt-recordings` bucket. The future API
  must issue short-lived playback URLs, enforce path/session ownership, and
  delete audio through the Storage API when an owner requests deletion.
- The data model keeps pending, failed and insufficient-evidence evaluations
  separate from scored attempts. Track must use scored, evidence-backed
  attempts rather than artificially scored completions.
- The active server API and Gemini Live adapter, transcript-based assessment,
  and frontend repository wiring are separate implementation milestones.

## Verification after deployment

Inspect the application tables, confirm row-level security, check grants for
`anon` and `authenticated`, confirm the bucket is private and has no browser
access policies, and verify the personal workspace has settings but zero
sessions. Run the security advisor. Do not report cloud readiness until the
migration is actually applied to the verified Flowt project.
