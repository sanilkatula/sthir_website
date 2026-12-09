# Sthir Website

<!-- sthir-release:start -->
<!-- sthir-release-version: v2.5 -->
## v2.5 — Fix boxed punctuation in headings

**Minor release** · Previous version: **v2.4**

Fix the boxed-cross marker in the Contact heading, “Tell us what you're looking
for,” by using the existing Work Sans fallback for punctuation that the supplied
Noka trial font renders as a placeholder.

[Compare with v2.4](https://github.com/sanilkatula/sthir_website/compare/v2.4...v2.5)

### Changes

- Restrict Noka's font coverage to its verified ASCII letters, digits, space,
  comma, hyphen, and period. Other punctuation, including apostrophes, uses
  the existing Work Sans fallback.
- Apply the same coverage to the shared typography stylesheet and the two
  experience-page font declarations so an earlier declaration cannot bring
  the broken glyphs back.
- Refresh stylesheet version URLs across all 12 pages, including the two
  experience-page stylesheets, so browsers request the corrected font rules.
- Keep the Contact heading text, form, and page layout intact. No backend or
  database changes are required.

### Validation

- Reproduced the exact Contact heading with the original font and confirmed
  that its apostrophe outlines form a boxed cross.
- Checked every ASCII code point against the placeholder outline. The corrected
  CSS coverage excludes every boxed-cross glyph, and Work Sans supplies the
  apostrophe.
- Rendered and inspected the corrected heading with the two actual font files;
  the apostrophe displays normally.
- All 13 existing automated tests passed, including Contact submission and
  form-to-backend integration checks using in-memory fixtures.
- Verified that all three font declarations use the same corrected coverage
  and that page stylesheet versions are refreshed. Git whitespace checks passed.
- Live browser visual review was unavailable because no browser was connected;
  the font-level rendering check was performed with CoreText instead.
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

Install development dependencies with `npm install`, then run `npm test`.
The tests use Node's `module.stripTypeScriptTypes` API; they were verified on
Node 26. They exercise the actual Edge API handler with in-memory database and
authentication fixtures, plus the signup forms and Pathways interactions.
Automated tests do not write to the live Supabase database or send emails.
