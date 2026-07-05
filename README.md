# pyris-blog

The Pyris Consulting blog — "From the Forge." A standalone **Astro 6 + Keystatic** site, deployed to **Vercel**, served to the public under `pyrisconsulting.com/blog/*` via a reverse-proxy in the main `pyris-consulting` Express app. This repo is blog-only; it does not contain the main marketing site or the Cyris intake app.

## How it's served

- Built with `base: '/blog'` and `site: 'https://pyrisconsulting.com'` (see `astro.config.mjs`).
- Deploys to Vercel at `pyris-blog.vercel.app`. A `postbuild` step (`scripts/post-build.mjs`) moves the built output under `/blog/` so the Vercel deploy serves correctly at `pyris-blog.vercel.app/blog/*`.
- The main site's Express app reverse-proxies `pyrisconsulting.com/blog/*` → `pyris-blog.vercel.app/blog/*` (dumb 1:1, no path rewrite). Readers only ever see the apex URL.

## Content model

- Posts live in `src/content/posts/*.md` as an Astro content collection.
- Frontmatter fields: `title`, `slug`, `description`, `date`, `icon`, and an optional `faq:` array of `{ q, a }` objects (the FAQ emitter — renders a visible FAQ section AND emits `FAQPage` JSON-LD).
- **`slug` == filename** for every post (no rename layer, no redirects). The exact slug set is enforced at build time — see the gate below.

## Editing content

Two paths, both live:

1. **Keystatic browser editor (github mode)** — go to `pyris-blog.vercel.app/keystatic`, sign in with GitHub, edit a post, save. Keystatic auto-commits to `main` via the GitHub API, which triggers a Vercel deploy. No local git needed for content edits.
2. **Edit the `.md` directly** — change frontmatter or body in `src/content/posts/{slug}.md`, commit, push. Same deploy result.

The first browser-editor save of any post produces a large one-time cosmetic re-style diff (Keystatic re-serializes the file). Verify semantics, not diff size.

## Commands

```
npm install            # install deps
npm run dev            # local dev server (Astro), Keystatic admin at /blog/keystatic in dev
npm run validate:posts # run the post-slug + parse gate manually
npm run build          # runs prebuild (validate:posts) -> astro build -> postbuild (post-build.mjs)
npm run preview        # preview the built output locally
```

`npm run build` is the command Vercel runs on deploy. It fires `prebuild` → `validate:posts` first (the gate below), so a broken or renamed post fails the build and never ships.

## The post-slug gate (`scripts/validate-posts.mjs`)

Runs as `prebuild` on every build. It:
- Checks the on-disk post slug set against `EXPECTED_SLUGS` (set-equality — fails loud on a missing OR extra slug, both directions).
- Opens every post through the same doc-model parse the Keystatic editor runs on open, failing loud on any post that would white-screen the editor (e.g. loose numbered lists — blank-line-separated list items break Keystatic's editor model).

**Adding a post:** add its slug to `EXPECTED_SLUGS` in `scripts/validate-posts.mjs`. **Renaming a slug is BANNED** — a rename orphans the live URL with no redirect. If a rename is ever genuinely needed, ship a `vercel.json` redirect in the same change.

Requires Node ≥ 22.18 (the gate imports `keystatic.config.ts`; see `engines` in `package.json`).

## Stack

Astro 6, `@astrojs/react`, `@astrojs/vercel`, `@astrojs/sitemap`, `@keystatic/astro` + `@keystatic/core` (github storage mode). Vercel deploy, server output mode (Keystatic forces it).

## Notes

- Cross-links to the main-site FAQ are apex-absolute (`https://pyrisconsulting.com/#faq-*`) inline in post bodies; links to other blog posts are `/blog/{slug}/`.
- `README.md`, `AGENTS.md`, `CLAUDE.md` in this repo are not tracked into the main-site canon; they're local repo docs. This README replaced the un-customized Astro starter boilerplate (S55).
