# AGENTS.md — pyris-blog

Guidance for any AI coding agent (Claude Code or otherwise) working in this repo. Pair with the universal layer (`@c:/projects/harness/claude-reference/universal/JAKE-RULES.md`, `@c:/projects/harness/claude-reference/universal/JAKE-STACK.md`) and the main-site canon (the Pyris Context + Forge, served via the wallaby-canon librarian). This file is the blog-repo-local orientation.

## What this repo is

The Pyris blog — Astro 6 + Keystatic, deployed to Vercel, reverse-proxied to `pyrisconsulting.com/blog/*` by the main `pyris-consulting` Express app. Blog-only. The main site, the Cyris intake loop, and all canon live in the `pyris-consulting` repo and the canon librarian — not here.

## Ground rules (inherited from the universal layer)

- **You MAY `git push`, but ONLY when Jake has given permission on a specific work track.** If it has not been discussed, do not assume you have it; commit and let Jake push. *(Corrected 9-5-26: this line read "Jake pushes every git commit by hand. Never `git push`." — push is now permission-gated, not prohibited.)* Fetch-first, explicit-path `git add` per file, never `-am`, never `&&` chaining, separate lines.
- **Plan-gate before building.** Present a consolidated plan, wait for Jake's explicit "go." Then execute the whole plan without per-edit prompting; surface deviations.
- **Full files, never diffs**, for deliverables. Disk over memory — verify against live files before authoring.
- **Do NOT author canon.** The main-site Context/Forge/handoffs are OC's to author and Jake's to land. In this repo, code and content are fair game after a plan-gate; canon is not.
- **The gate is a LIVE-URL check, not build-green.** For anything touching a deploy boundary or runtime behavior, a green build proves nothing — load the deployed URL and click the actual thing.

## Blog-specific invariants (do not violate)

- **`slug` == filename** for every post; the exact slug set is enforced by `scripts/validate-posts.mjs` (`EXPECTED_SLUGS`, run as `prebuild`). Adding a post = add its slug there. **Slug renames are BANNED** (orphans the live URL, no redirect) — a real rename ships a `vercel.json` redirect in the same unit.
- **`base: '/blog'` stays** in `astro.config.mjs`. The `postbuild` script (`scripts/post-build.mjs`) hand-maintains the Vercel output layout under `/blog/` — if a build fails at `postbuild`, suspect an `@astrojs/vercel` version bump first.
- **FAQ shape is `{ q, a }`** — in `keystatic.config.ts`, `content.config.ts` (zod), the render + JSON-LD in `BlogPost.astro`, and every post's `faq:` frontmatter. Never `{ question, answer }` — Keystatic silently drops keys not in the schema, so a mismatched shape is a data-loss trap.
- **Loose numbered lists are banned in post markdown** — blank-line-separated list items wrap their text in paragraph nodes that break Keystatic's editor model (white-screens on open). The `validate:posts` gate catches this.
- **Nested emphasis (`**bold *italic***`) is a Keystatic round-trip mangle risk** — verify by editor round-trip if you touch such a line.
- **Reverse cross-links to the main-site FAQ are apex-absolute** (`https://pyrisconsulting.com/#faq-*`), inline in post bodies — NOT in `faq:` frontmatter (that's the emitter's on-page FAQ surface, a different thing). Links to sibling posts are `/blog/{slug}/`.
- **Keystatic storage is github mode** — saves auto-commit to `main` and auto-deploy. The Keystatic base-path dev-plugin in `astro.config.mjs` (`configureServer`) is DEV-ONLY and inert on prod; don't assume it carries prod routing.

## Commands

`npm run dev` · `npm run validate:posts` · `npm run build` (fires prebuild→validate, then astro build, then postbuild) · `npm run preview`. Node ≥ 22.18. Deploy command on Vercel MUST stay `npm run build` (bare `astro build` would skip the prebuild gate).

## Harness note

CC delete/rename-revert routes (`rm`, `Remove-Item`, `git clean`, rename-revert) are harness-denied — those cleanup steps are Jake's by hand. Don't route around it; surface the command for Jake to run.

*S55 (7-4-26): replaced un-customized starter boilerplate with real repo orientation. Per JC#2 audit CMP-3.*

## Drawers (The_Repo_Standard.md §1)

Working files go in `_scratch/`; junk an agent would delete goes in `trash/` (CC cannot `rm`; Jake empties
it). Both are gitignored, never served and never described. Canon lives in `canon/`; a closed phase moves
whole to `canon/_archive/<arc>/`. Do not invent a second scratch drawer under any name. *(Added by the §8
pass, 9-6-26.)*
