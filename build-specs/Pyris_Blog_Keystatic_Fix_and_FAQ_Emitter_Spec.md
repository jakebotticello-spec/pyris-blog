# Pyris Blog — Keystatic Base-Path Fix + FAQ Emitter — CC Build Spec

*Authored 7-02-26 (OC). Repo: `pyris-blog` (`c:\pyriscode\code\blog`), Astro 6 + Keystatic, Vercel. Two independently-gated bites in one spec. CC plan-gates and WAITS for Jake's "go" before touching files. Jake pushes by hand.*

---

## MOVE 0 — LIVE HARVEST (do this first, before any edit; §5.4 reconcile-don't-inherit)

OC has read `keystatic.config.ts` and `astro.config.mjs` off the librarian and quotes them below. OC has **NOT** seen the post-render layout or any middleware — CC confirms these against live disk before speccing line edits:

1. **Confirm current HEAD** of `pyris-blog` (`git rev-parse HEAD`). Handoff/Context carry blog HEAD `6edfbeb` — verify it hasn't moved. Disk wins.
2. **Find the post-render layout** — the `.astro` file that renders a single blog post (likely `src/layouts/*.astro` or `src/pages/blog/[...slug].astro` or `src/pages/[...slug].astro`). This is where BlogPosting JSON-LD currently emits (Phase 4) and where FAQPage JSON-LD will be added. Report its path + the current `<head>`/JSON-LD block verbatim.
3. **Confirm whether `src/middleware.ts` (or `.js`) exists.** Bite A's fix depends on this. Report present/absent + contents if present.
4. **Confirm the Keystatic version** in `package.json` (`@keystatic/astro` and `@keystatic/core`). The base-path behavior is version-sensitive; Context carries `@keystatic/core@0.5.50`.
5. **Re-read `build-specs/pyris_blog_faqs.md`** off live disk — it is the FAQ content source of record (7 posts, answer-first Q&As). Bite B backfills from it.

6. **⚠️ BITE-B-COMPLETION RECONCILE (do this even if told "Bite B is done").** A prior session may claim Bite B shipped. Verify the FOUR halves of Bite B independently against disk — they can ship partially:
   - **(a) Keystatic schema** — does `keystatic.config.ts` have the `faq` field? *(OC read on 7-02-26: NO.)* If missing, B1 is not done — data-loss risk (see B1 warning).
   - **(b) Astro content-collection schema** — does `content.config.ts`/`content/config.ts` have the `faq` zod field (`.optional()`)? If missing, backfilled posts fail validation on build.
   - **(c) Render + JSON-LD** — does the post layout render the visible FAQ from `faq:` frontmatter AND emit conditional `FAQPage` JSON-LD?
   - **(d) Backfill** — do all 7 posts carry `faq:` frontmatter arrays matching `pyris_blog_faqs.md`?
   Report each half present/absent. "Complete" requires all four. If some shipped and some didn't, the spec's job is to finish the missing halves — and to check that a partial ship didn't already cause the double-render (body-prose FAQ + emitter FAQ both showing) or a Keystatic-save frontmatter strip.

Report all six at plan-gate. Do not inherit OC's quoted config or any "done" claim if live disk differs — flag the delta.

---

## CONFIRMED CONFIG (OC-read, for reference — CC re-verifies)

`astro.config.mjs`:
```js
export default defineConfig({
  site: 'https://pyrisconsulting.com',
  base: '/blog',
  adapter: vercel(),
  integrations: [react(), keystatic(), sitemap()],
});
```

`keystatic.config.ts` — `storage: { kind: 'local' }`, collection `posts`, `path: 'src/content/posts/*'`, `slugField: 'slug'`, schema fields: `title`, `slug`, `description`, `date`, `icon`, `content` (a `fields.document` with `.md` contentExtension override). **The FAQ emitter (Bite B) adds a `faq` field to this schema.**

---

# BITE A — KEYSTATIC BASE-PATH FIX

**Gate:** own `/code-review`. Ships and live-verifies BEFORE Bite B starts.

## The bug (confirmed by live symptom)

`base: '/blog'` is set. Keystatic's admin UI (`@keystatic/astro`) is **not base-aware for its own client-side routing.** Observed: hitting `localhost:4321/blog/keystatic` and clicking "Posts" navigates the UI to `localhost:4321/keystatic/collection/posts` — the `/blog` prefix is **stripped**. The UI then fetches its data API at the un-based path (`/keystatic/api/...` / `/api/keystatic/...`), which is not mounted there (the integration mounts under `/blog`), so the server returns the plain-text string `Not Found`. The UI does `JSON.parse("Not Found")` → **"Unexpected token 'N', 'Not Found' is not valid JSON."**

Root cause: **the Keystatic admin app assumes root-mount and does not honor Astro's `base` for its internal navigation and API calls.** This is known `@keystatic/astro` + non-root-`base` friction, not a corrupt install. The post-render side of the site is unaffected (posts render fine); only the admin UI is broken.

## Fix options (CC evaluates against harvested layout/middleware; pick one, justify at plan-gate)

**Option 1 — Middleware rewrite (preferred if middleware is viable).** Add/extend `src/middleware.ts` to catch requests to the un-based Keystatic UI + API paths (`/keystatic/*`, `/api/keystatic/*`) and rewrite/redirect them to their based equivalents (`/blog/keystatic/*`, `/blog/api/keystatic/*`), so the stripped-prefix calls resolve. Must NOT interfere with the post routes or the apex proxy. Astro middleware runs in dev and on Vercel — confirm both.

**Option 2 — Keystatic UI base config.** Check whether the installed `@keystatic/astro` version exposes a base/prefix option for the admin route. If a supported config knob makes the UI base-aware, that is cleaner than a rewrite. (Version-dependent — CC confirms from the installed package, not assumption.)

**Option 3 — Accept un-based admin, document it.** If the UI genuinely only works root-mounted, the pragmatic path is: run/serve Keystatic admin at the un-based `/keystatic` and ensure its API is ALSO reachable un-based in dev (a dev-only route alias). Prod admin (`pyrisconsulting.com/blog/keystatic`) is a separate question — the proxy already forwards `/blog/*`; `/keystatic` and `/api/keystatic` are NOT proxied per Context, so **prod admin is not expected to work regardless** and that's fine: Keystatic is `kind: 'local'`, it's a LOCAL authoring tool. **This is the key reframe: Keystatic only ever needs to work on localhost against Jake's disk. Prod Keystatic was never going to read files (local storage + read-only Vercel FS).** So Bite A's real success target is *local* admin working, not prod.

**OC recommendation:** Option 1 if middleware is clean; fall back to Option 3 (dev-local target only) if the UI is stubbornly root-only. Do NOT spend the night forcing prod admin — it's out of scope by design (local storage).

## Bite A success gate (LIVE, not build-green)

Dev server up. Navigate `localhost:4321/blog/keystatic` (or the agreed admin URL) → click **Posts** → **the 5 existing posts load in the collection list** (no JSON error). Open one → the document editor renders its body. Create a throwaway test entry → confirm it writes a `.md` to `src/content/posts/` with correct frontmatter → delete it. That round-trip is the gate. Report pass/fail with the working URL.

---

# BITE B — FAQ EMITTER (single-source `faq:` frontmatter → visible render + FAQPage JSON-LD)

**Gate:** own `/code-review`. Starts only after Bite A ships + live-verifies. Runtime-schema change → live Rich-Results validation is the gate, NOT build-green.

## Goal

One source of truth for each post's FAQ: a `faq:` array in frontmatter that BOTH (a) renders visibly on the page AND (b) emits `FAQPage` JSON-LD. Kills the current split where visible-prose FAQ and structured schema are separate concerns. Backfill all 7 posts from `build-specs/pyris_blog_faqs.md`.

## B1 — Schema: add `faq` field to the Keystatic collection

> **⚠️ KNOWN-GAP CHECK (7-02-26, OC live-read).** As of the last librarian read, `keystatic.config.ts` schema is `title, slug, description, date, icon, content` — **NO `faq` field.** If any prior "Bite B complete" claim exists, it did NOT add the `faq` field to the Keystatic schema. This is the exact "green-but-incomplete" trap: the emitter can ship on the Astro/render side (frontmatter → FAQPage JSON-LD) while the **Keystatic CMS half is skipped**, leaving a state where `faq:` frontmatter emits correctly BUT is **not editable through the Keystatic UI** (Keystatic silently ignores frontmatter keys not in its schema, and on save may DROP them — a data-loss risk: editing a backfilled post in Keystatic could strip its `faq:` array). **CC MUST verify this field is present in `keystatic.config.ts` and, if absent, add it — even if told Bite B is done.** Do not inherit "complete"; confirm on disk.

In `keystatic.config.ts`, add to the `posts` schema:
```ts
faq: fields.array(
  fields.object({
    question: fields.text({ label: 'Question' }),
    answer: fields.text({ label: 'Answer', multiline: true }),
  }),
  { label: 'FAQ', itemLabel: (props) => props.fields.question.value }
),
```
And add the matching field to the Astro content-collection schema (`src/content.config.ts` or `src/content/config.ts` — CC confirms which) so `.md` frontmatter validates:
```ts
faq: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
```
`.optional()` is REQUIRED — posts without a `faq:` array must still build (graceful, no schema error). This mirrors the Phase-4 `faq` `.optional()` pattern already in the sitemap/schema work.

## B2 — Render: visible FAQ + JSON-LD in the post layout

In the harvested post-render layout:

1. **Visible block** — after the post body, if `post.data.faq?.length`, render a "Frequently Asked Questions" section: each `question` as an `<h3>` (or the existing FAQ heading level), `answer` as prose below. Match the existing posts' visible-FAQ styling.
2. **JSON-LD block** — if `post.data.faq?.length`, emit a `FAQPage` script alongside the existing `BlogPosting` block:
```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    { "@type": "Question", "name": "<question>",
      "acceptedAnswer": { "@type": "Answer", "text": "<answer>" } }
  ]
}
```
**Conditional emit — do NOT emit an empty FAQPage.** No `faq:` array → no FAQPage block at all (the dormant-emitter rule: empty schema is worse than none). This is why `.optional()` + the length guard are load-bearing.

3. **Escaping** — `answer` text may contain quotes/apostrophes; ensure proper JSON string escaping in the JSON-LD (use Astro's JSON serialization, not string concatenation).

## B3 — Backfill the 7 posts' frontmatter

Source: `build-specs/pyris_blog_faqs.md` (POST 1–7). For each of the 5 existing posts + the new flat-pack post, add the `faq:` array to frontmatter from that file's matching POST block. YAML shape:
```yaml
faq:
  - question: "What's the difference between AI and automation for a small business?"
    answer: "Automation makes a defined, repeatable process run..."
  - question: "..."
    answer: "..."
```
- **Match POST blocks to slugs correctly** — the FAQ file's URLs map to slugs; verify each against the live filename. Known slug: the oversight post is `ai-oversight-register-drift` (NOT `the-ai-oversight-register`); the build-log is `build-log-1-cypher-auxiliary-brain`.
- **The new flat-pack post** (`ai-automation-small-business-problems`) uses POST 6's 7 Q&As. **If it already shipped with visible-prose FAQ (file-drop path), REMOVE the hand-pasted prose FAQ from its body when adding the `faq:` frontmatter** — otherwise the FAQ renders twice (once from body prose, once from the emitter). Single source: frontmatter only.
- **The `95%` attribution** — the flat-pack post's body + FAQ use "Gartner data shows roughly 95%"; keep that consistent when the FAQ moves to frontmatter.
- **Quote/apostrophe discipline** in YAML — answers contain apostrophes and `$`; use double-quoted YAML scalars or block scalars (`>`/`|`) so they parse. CRLF discipline per repo norms.

## Bite B success gate (LIVE, not build-green)

1. Local build green + all 6 posts (5 existing + flat-pack) render their visible FAQ from frontmatter (not from body prose — confirm no double-render).
2. After push + Vercel deploy: run each post URL through **Google Rich Results Test** → FAQPage detected, 0 errors, correct Q&A count per post. (BlogPosting must still validate alongside — don't regress Phase 4.)
3. A post WITHOUT a `faq:` array (if any remain) emits NO FAQPage block — confirm the conditional guard holds.

---

## SEQUENCING & DISCIPLINE

- **Bite A ships + live-verifies BEFORE Bite B.** Two separate `/code-review` gates, two separate hand-pushes by Jake. Don't couple a routing fix to a schema change.
- **CC plan-gates before EACH bite** — consolidated plan, wait for Jake's "go."
- **Blog repo = deploy-boundary + runtime surface.** For BOTH bites the gate is a LIVE-URL check (admin round-trip for A; Rich Results + render for B), never build-green (§14 live-verify lesson — the whole S42→S46 arc).
- **Jake pushes every commit by hand**, explicit-path `git add`, fetch-first, separate lines.
- **CC does not author canon.** After both bites land, OC updates Context (emitter now live; Keystatic base-path resolved; LinkMap Build-Note #4 stale-note can close).
- **The flat-pack post itself:** if Jake ships it via file-drop BEFORE this build, Bite B's backfill converts its body-prose FAQ → frontmatter (remove the prose). If Jake holds the post until AFTER Bite B, author it directly with `faq:` frontmatter from the start (cleaner — no prose-removal step). **Jake's call which order.**

---

## OPEN FOR JAKE (not blocking the spec)

- **Prod Keystatic admin** is out of scope (local-storage tool; prod FS read-only; `/keystatic` not proxied). If Jake ever wants cloud-editable Keystatic, that's a `storage: { kind: 'github' }` migration — a SEPARATE future project with its own auth/commit-flow implications (and it would bypass hand-push discipline, so it needs a deliberate decision, not a drto-by).
- **Whether to author the flat-pack post before or after Bite B** — determines if there's a prose-FAQ-removal step. Jake decides.
