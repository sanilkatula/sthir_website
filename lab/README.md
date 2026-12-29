# Discernment Lab

The 8–10 minute Lab replaces the home page's 30-second Clarity Check and has a
free entry on Pathways. The old quiz is kept commented out. Students answer three
starters, work through five stages of one case, and receive six rubric scores,
two totals, and five observations. They can resume, retake, select earlier results,
and download the selected attempt.

## Website integration

The Lab uses the website's shared `site.css`, `interior.css`, and `typography.css`
for its fixed Sthir navigation, logo, page introduction, content width, fonts,
colors, and full footer. The footer's email signup uses the existing interest
handler. The Lab has one compact top header (about 64 px), with only Dispositions
and Sign in beside the Sthir logo. There is no secondary "Your Lab" toolbar.
Question changes and the skip link focus the exercise below the measured header;
the pilot budget uses the same offset. A **Begin** button below three concise
instructions reveals the first question. Matched cases offer account creation,
while the top Sign in button opens login. Returning students keep their saved
case. Results and previous attempts are accessible from the main Lab content.

The results grid contains two totals, with explanations and observations below.
There is one page H1. Local fonts and the strict content security policy are kept.
The shared floating helper supports streamed guidance and contact/booking controls
without reading assessment answers or progress.

The release suite has 68 passing tests, including navigation/focus behavior,
Lab footer integration, admin analytics, and streaming helper checks. Browser
visual review remains unavailable because no browser is connected.

## Hosting decision

The owner explicitly approved using the current GitHub Pages hosting and
**Supabase sign-in and private storage** instead of the attached specification's
Worker, SQLite, custom password hashing, and HttpOnly-cookie account service.

- GitHub Pages serves `frontend/discernment-lab/` and its local fonts and SDK.
- Supabase Auth handles passwords, confirmation emails, access tokens, and refresh
  token rotation. No custom password table or password hashing is introduced.
- The official Supabase SDK uses session storage by default, or local storage for
  the explicit 30-day option. This is browser-accessible token storage, not an
  HttpOnly cookie. No assessment answers are stored there by the Lab.
- A private Edge Function verifies the token with Auth before accessing progress.
  Fixed app sessions expire after 12 hours or 30 days and cannot be extended by
  refreshing an access token. Logout revokes the current app session.
- Private PostgreSQL tables use RLS. Authenticated clients cannot write progress
  directly or call the save RPC. The function performs validated conditional writes.
- Cross-origin writes accept JSON only from the configured site origins. The Lab
  sends bearer tokens, not cookies. Responses are private and non-cacheable.

The six cases, option order, matching, timing budget, and rubric use Appendix A
of [the source specification](../openspec/specs/sthir-discernment-lab/spec.md).
The build strips answer keys, fact classifications, and the completed fixture
from the public pack. Scores are recomputed by the server. The exercise remains
formative: it does not establish career fit, personality, or actual follow-through.

## Local work and checks

```sh
npm ci
npm run build:lab
npm test
npm run dev:frontend
```

Open `http://localhost:3000/discernment-lab/`. The three starter questions are
public. Real sign-in and saving require the deployed Supabase service below;
the static server does not simulate a successful save.

Tests use the actual assessment handler and SQL migration in an isolated PGlite
PostgreSQL database, plus DOM interactions and the official Supabase SDK. Auth
provider calls are test fixtures. Tests never send confirmation emails or write
to production. Node 24 or newer is required; CI uses Node 24. Browser visual and
keyboard review remains to be performed when a browser is connected.

## Deploy the backend before publishing the frontend

### Deployment status — December 19, 2026

The backend was deployed through Supabase CLI 3.7.0 to the existing **STHIR**
project, `dsxzrbhyqhsmpbsyapxh`:

- Applied and recorded migration `202612190001_discernment_lab`.
- Deployed the new `discernment-lab` function and its private content pack.
- Verified RLS on all three Lab tables and effective RPC execution privileges.
  Anonymous direct table reads and the save RPC return 401.
- Set the Auth site URL to `https://sthir.education` and allowed the production,
  www, and local Lab redirect URLs in `supabase/config.toml`. Preserved local
  root redirects and all undeclared Auth settings, including email confirmation.
- Verified public journey reads, protected write rejection, CORS, malformed
  registration rejection, generic failed login, and enabled email sign-in.
- The existing `database-api-calls` health and event endpoints still return 200.
  Existing functions and data were not replaced.

The frontend is included in release v2.6. No live test accounts were created
and no confirmation emails were sent. Live authenticated completion and a browser
visual review remain unverified; local tests exercise the Auth client, assessment
handler, and actual SQL migration with isolated test accounts.

### Repeatable deployment

Use the same Supabase project configured in `frontend/config.json`. Inspect its
existing migrations and tables first. The new tables are namespaced with `lab_`;
the existing events, interests, users, and deployed API/Groq functions are preserved.

The CLI workflow used for the additive schema and function is:

```sh
supabase db push --remote=dsxzrbhyqhsmpbsyapxh --skip-vault --dry-run
supabase db push --remote=dsxzrbhyqhsmpbsyapxh --skip-vault --yes
supabase functions deploy discernment-lab --remote=dsxzrbhyqhsmpbsyapxh --use-api --no-verify-jwt --yes
supabase config diff --remote=dsxzrbhyqhsmpbsyapxh
supabase config push --remote=dsxzrbhyqhsmpbsyapxh --yes
```

These commands use the signed-in CLI account. Do not put account access tokens,
database passwords, or service-role keys in Git. Review the migration preview and
configuration diff before each future deployment; the CLI version above updates
only configuration properties explicitly declared in the project file.

1. Apply the reviewed migrations in `supabase/migrations/`, including the Lab,
   admin analytics view, and helper rate-limit table, through the project’s
   migration workflow.
   Do not run the old reference schema from Appendix B on production.
2. Deploy `supabase/functions/discernment-lab/index.ts` and its `_shared` imports
   as a new function named `discernment-lab`. Set gateway `verify_jwt=false`, as in
   `supabase/config.toml`, so public registration/login reach the handler. The
   handler itself requires verified Auth and an active app session for private work.
3. The function uses Supabase's built-in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY`. Never put the service-role key in the frontend.
   Optionally set `STHIR_LAB_ORIGINS` to a comma-separated origin allowlist. Defaults
   include `https://sthir.education`, `https://www.sthir.education`, and localhost
   port 3000 for development. Existing Groq configuration is not changed.
4. Check Supabase Auth: email/password sign-in enabled, account confirmation policy
   intentional, and allowed redirect URLs include
   `https://sthir.education/discernment-lab/` and the `www` equivalent if used.
   When confirmation is required, the Lab prompts the student to confirm and sign
   in again; it does not claim the account is already signed in.
   The checked-in Auth configuration declares only the site URL and redirect list;
   preserve the remote confirmation policy when applying it.
5. Smoke-test with designated test accounts: registration/confirmation, login,
   save/reload, completion, retake/history/download, two-account isolation, and
   logout. Check the existing contact/interest service remains available.
6. Publish the frontend through the repository release skill. Pages CI builds the
   local SDK and public content pack, runs tests, and uploads **only `frontend/`**.
   The private source spec, answer pack, SQL, and tests are outside that artifact.

The build reads only the public URL and anonymous key from `frontend/config.json`.
It generates `frontend/discernment-lab/vendor/supabase.js` (ignored by Git) and a
same-origin content security policy allowing connections to the configured
Supabase project. Install dependencies and run the build before serving a fresh
checkout. Keep answer keys and service-role credentials outside the frontend.

## Save behavior

Changes debounce for 180 ms and serialize. Each write includes the authenticated
account, integer server revision, and the run's separate `student-v1` rubric ID.
The database locks the participant row and rejects a stale revision. Identical
retries return the already committed revision, including a retake replay. Retakes
archive once, only after confirming a new matched case.

Temporary failures retain the snapshot in memory and offer Retry. A failed older
snapshot is retried before newer edits. Conflicts stop automatic writes and ask
before reloading. Session expiry hides private results and keeps any unsaved draft
in the current tab for same-account recovery. Closing the tab can lose unsaved
answers; the save status makes this visible. A late response from a retired save
queue cannot restore private UI state.

The legacy browser import is offered only to an empty signed-in account and only
after confirmation. It leaves the original browser copy intact. Post-session and
follow-up routes and writes remain closed.


## Admin analytics

Open `/admin/discernment-lab/` from the Admin Home card or **Lab Analytics**
menu. Use the existing admin sign-in. All analytics requests verify the access
token with Supabase Auth and recheck `public.users.is_admin = true`; they do not
require a student Lab session. Ordinary students cannot access this API.

Responses are saved in `public.lab_assessment_progress`, keyed by the Auth user
ID. `journey.pre` holds the current attempt and `attempts` holds archived,
completed attempts. Scores are calculated by the server using the existing
rubric. Introductory interest answers are not persisted. The private
`lab_admin_progress` view joins the saved progress to the account email in
`auth.users`; only the service role can read it, never browser database roles.
No response data is copied into public site files.

The dashboard includes saved participants, completed and in-progress attempts,
participant completion rate, score averages, case counts, email/case search,
status filters, and pages of 50 attempts. Detail requests return readable answers,
opened sources in order, the plan, and the optional personal reflection. Retakes
count separately in score averages; completion rate counts each participant once.
Visitors without a saved attempt aren't included. The overview currently scans
saved rows in batches of 250; for a much larger dataset, move aggregation into SQL.

On December 26, 2026, migration `202612260001_lab_admin_analytics` and the Lab
function update were deployed to the existing STHIR project. The frontend is included in release v2.6. Tests cover role enforcement, direct database
access denial, pagination across database batches, historical attempts, filters,
escaped free text, and clearing responses on logout. Live checks use unauthenticated
requests; no production admin account is impersonated or created for testing.
