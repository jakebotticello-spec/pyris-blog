// validate-posts.mjs · v1.0 · S53
// Pre-commit gate: opens every Keystatic post through the same doc-model parse
// the editor runs on open (fromMarkdoc via content.reader.parse), failing loud
// on any post that would white-screen the editor (e.g. S51 loose lists).

import path from 'node:path';
import { createReader } from '@keystatic/core/reader';
import config from '../keystatic.config.ts';

const EXPECTED_COUNT = 6;
const repoRoot = path.join(import.meta.dirname, '..');

const reader = createReader(repoRoot, config);

const slugs = await reader.collections.posts.list();

if (slugs.length !== EXPECTED_COUNT) {
  console.error(
    `\n✗ Expected ${EXPECTED_COUNT} posts, found ${slugs.length}. ` +
    `Update EXPECTED_COUNT in scripts/validate-posts.mjs if this is intentional.`,
  );
  console.error(`  Found: ${slugs.join(', ') || '(none)'}`);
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
