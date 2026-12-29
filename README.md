# Sthir Website

<!-- sthir-release:start -->
<!-- sthir-release-version: v2.6 -->
## v2.6 — Discernment Lab, admin analytics, and streaming help

**Minor release** · Previous version: **v2.5** · December 29, 2026

Add a complete Discernment Lab, private response analytics, and an icon-only AI
help widget while retaining the website's existing overall layout and branding.

[Compare with v2.5](https://github.com/sanilkatula/sthir_website/compare/v2.5...v2.6)

### Changes

- Replace the home page's 30-second Clarity Check and the Clarity muscle action
  with the free 8–10 minute Discernment Lab. Keep the old quiz commented out;
  add a dedicated Lab entry alongside the existing Pathways options.
- Introduce a clean Lab welcome screen with a **Begin** button. Questions appear
  only after starting. Use the shared website styling, compact header, and full
  footer; limit Lab navigation to Dispositions and Sign in beside the Sthir logo.
- Add three unscored case-matching questions and five assessment stages, including
  evidence exploration, a simulated time budget, and a personal next step. Show
  six rubric dimensions, choice-quality and action-planning totals, and observations.
- Support Supabase email/password sign-in, progress saving and resuming, completion,
  retakes, attempt history, and selected-result downloads. Add private tables,
  row-level access controls, expiring sessions, validated saves, conflict handling,
  and retry/recovery behavior. Interest questions are not persisted.
- Add **Lab Analytics** to Admin: participation and completion totals, score
  averages, case breakdowns, email/case search, status filters, paginated attempts,
  and readable individual responses. Verify admin permission on every request.
- Add a floating, icon-only help button on all nine public pages. Its Sthir-branded
  panel includes booking/contact cards, suggested questions, a scrolling
  conversation, and a fixed message box, with layouts for desktop and mobile.
- Connect the helper to the existing Groq API. Replies stream into the chat;
  interrupted responses are labelled and closing the helper cancels the request.
  Preserve existing AI reflection tools. Use curated public information, bounded
  requests, and service-side rate limiting; do not save chat transcripts in Sthir.
- Open the existing Cal.com calendar for real bookings. Send explicitly submitted
  contact forms to **Admin → Interests**, labelled `site-help`. The AI cannot
  create or confirm appointments, submit contact messages, or access Lab responses.
- Reduce header height and branding/navigation sizes across the site. Update
  existing testimonials with student university/year details, spell out University
  of California, Santa Barbara, and keep the separate identity banner commented out.
- Build the local Supabase SDK and public Lab content during Pages deployment,
  excluding scoring keys from the frontend pack. Add module MIME support to the
  local server, migration tracking, and regression checks to the deployment workflow.

### Validation

- Clean `npm ci` and the Lab build passed. All 68 automated tests pass on Node 24
  (the Pages CI major version), covering the existing events/contact/Pathways flows,
  Lab matching and scoring, real SQL access rules and save behavior, Auth client
  integration, admin analytics, and helper rendering, contact submission and streaming.
- Live Supabase checks confirmed protected endpoints reject anonymous access,
  existing API health/events remain available, and the new Groq helper and original
  reflection mode both return answers. Streaming delivered incremental answer
  chunks and a successful completion event.
- The backend migrations, Lab/admin endpoints, Auth redirect configuration, and
  Groq streaming support are deployed to the existing Supabase project.
- Localhost serves the new pages and assets. Browser visual review was unavailable
  because no browser was connected. Live authenticated student completion and admin
  response review were not performed; automated tests cover those flows.
- The production dependency audit reports no vulnerabilities. Two high-severity
  findings remain in the existing test-only jsdom/parse5 dependency chain; this
  tooling is not part of the deployed frontend.
- The owner manages screenshots; this release updates text notes only.
<!-- sthir-release:end -->

- `frontend/` hosted as a plain static site on Cloudflare Pages or GitHub Pages
- Supabase handles the database, auth, and Edge Functions
- `supabase/functions/api` replaces the deployed Express backend

## Structure

- `frontend/`
  Static site, with a small local server available in `frontend/server.js`
- `supabase/schema.sql`
  Tables, triggers, and RLS for `users`, `events`, and `interests`
- `supabase/functions/api/index.ts`
  Supabase Edge API for public events, admin actions, and interest submissions
- `supabase/functions/groq-proxy/index.ts`
  Supabase Edge Function that hides the Groq API key

## Checks

Install dependencies with `npm ci`, then run `npm run build:lab` and `npm test`.
The tests use Node's `module.stripTypeScriptTypes` API; they were verified on
Node 26. They exercise the actual Edge API handler with in-memory database and
authentication fixtures, plus the signup forms and Pathways interactions.
Automated tests do not write to the live Supabase database or send emails.

## Discernment Lab implementation

The new Lab replaces the Clarity Check and uses the existing hosting with
Supabase Auth and private progress storage. See [Lab setup and deployment](lab/README.md)
for the approved architecture changes, tests, and required backend deployment
before publishing the frontend. The feature is included in v2.6.
The Lab backend migration, function, and Auth redirects were deployed to the
existing Supabase project on December 19, 2026; admin analytics and streaming
help were deployed on December 26–29, 2026.

### Floating website help

The public pages include a floating **Help** button with an AI website guide,
Cal.com booking link, and an explicit contact form. Pathway suggestions, Lab
instructions and links to Pathways, the Lab and Journal are available there.
Contact submissions use the existing `/interests` endpoint and appear in
**Admin → Interests** with source `site-help`. Chat text is not attached to them.
The widget does not appear in admin workspaces and never reads assessment answers.

The guide uses the existing `groq-prompt` Edge Function with `mode: site-help`.
With `stream: true`, visible answer text arrives incrementally over server-sent
events; older JSON clients remain supported. Interrupted replies are labelled,
and closing the helper cancels the request. Streaming was deployed and checked
against the live API on December 29, 2026.

Its curated public information and boundaries live in
`supabase/functions/_shared/site-help/knowledge.mjs`; update these when offerings
change. Server credentials stay in Supabase secrets. Conversation history lives
only in page memory and is sent to Groq for replies; Sthir does not save chat
transcripts. The booking control opens Cal.com, where the visitor completes the
actual booking; the model cannot create or confirm appointments.

Migration `202612260002_site_help_rate_limits.sql` adds a service-only request
counter (20 helper requests per network per 15 minutes). Only hashed network
buckets and counters are stored. Booking and contact remain usable if AI is
unavailable. Apply migrations and deploy with:

```sh
supabase db push --remote=dsxzrbhyqhsmpbsyapxh --skip-vault --dry-run
supabase db push --remote=dsxzrbhyqhsmpbsyapxh --skip-vault --yes
supabase functions deploy groq-prompt --remote=dsxzrbhyqhsmpbsyapxh --use-api --yes
```

`supabase/config.toml` maps the deployed function name to the existing local
`groq-proxy/index.ts` entrypoint and preserves JWT verification. The existing AI
reflection request contract remains supported. Backend changes were deployed on
December 27, 2026, and both request modes returned live answers. The frontend is included in v2.6. Automated checks cover provider failures,
request limits, safe rendering, booking links, explicit contact submission,
legacy AI compatibility and integration across all nine public pages.
