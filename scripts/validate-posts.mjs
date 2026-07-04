// validate-posts.mjs · v1.1 · S54
// Pre-commit gate: opens every Keystatic post through the same doc-model parse
// the editor runs on open (fromMarkdoc via content.reader.parse), failing loud
// on any post that would white-screen the editor (e.g. S51 loose lists).
// S54: count check -> EXPECTED_SLUGS set-equality (D3), wired as `prebuild` (D2)
// so Vercel's `npm run build` fires it on every deploy — github-mode auto-commits
// bypass local hooks, so the deploy path is the only gate that matters.

import path from 'node:path';
import { createReader } from '@keystatic/core/reader';
import config from '../keystatic.config.ts';

// The exact slug contract. Slug === filename (no rename layer, no redirects).
// A post added intentionally: add its slug here. A slug RENAME is BANNED — a
// rename orphans the live URL with no vercel.json redirect to catch it (JC fix
// spec ruling #2). Set-equality below subsumes the old count check.
const EXPECTED_SLUGS = new Set([
  'ai-automation-small-business-problems',
  'ai-oversight-register-drift',
  'build-log-1-cypher-auxiliary-brain',
  'how-to-implement-ai-in-small-business',
  'how-to-scale-small-business-operations',
  'we-need-ai-what-you-actually-need',
]);
const repoRoot = path.join(import.meta.dirname, '..');

const reader = createReader(repoRoot, config);

const slugs = await reader.collections.posts.list();

const found = new Set(slugs);
const missing = [...EXPECTED_SLUGS].filter((s) => !found.has(s));
const extra = [...found].filter((s) => !EXPECTED_SLUGS.has(s));

if (missing.length || extra.length) {
  console.error(`\n✗ Post slug set does not match EXPECTED_SLUGS.`);
  if (missing.length) {
    console.error(`  Missing (expected on disk, not found): ${missing.join(', ')}`);
  }
  if (extra.length) {
    console.error(`  Unexpected (found on disk, not expected): ${extra.join(', ')}`);
  }
  console.error(
    `\n  If a post was intentionally ADDED, add its slug to EXPECTED_SLUGS in\n` +
    `  scripts/validate-posts.mjs. Slug RENAMES are BANNED — a rename orphans the\n` +
    `  live URL with no redirect. See the JC fix spec ruling #2.`,
  );
  process.exit(1);
}

const failures = [];

for (const slug of slugs) {
  const file = `src/content/posts/${slug}.md`;
  try {
    // resolveLinkedFiles:true forces the content field's lazy thunk to resolve,
    // which runs content.reader.parse -> fromMarkdoc. Without it the parse never
    // fires and a broken post passes silently.
    const entry = await reader.collections.posts.read(slug, { resolveLinkedFiles: true });
    // read() returns null (not throws) when the data file is missing/unreadable
    // or the slug hits an internal guard. list() enumerated this slug, so null
    // here is a real failure — treat it as one instead of logging a false PASS.
    if (entry === null) {
      throw new Error('read() returned null — entry not found or unreadable');
    }
    console.log(`  PASS  ${file}`);
  } catch (err) {
    console.log(`  FAIL  ${file}`);
    failures.push({ file, message: err?.message ?? String(err) });
  }
}

if (failures.length) {
  console.error(`\n✗ ${failures.length}/${slugs.length} posts failed to parse:\n`);
  for (const { file, message } of failures) {
    console.error(`  ${file}`);
    console.error(`    ${message.replace(/\n/g, '\n    ')}\n`);
  }
  process.exit(1);
}

console.log(`\n✓ ${slugs.length}/${slugs.length} posts parse clean`);
process.exit(0);
