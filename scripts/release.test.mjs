import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readPackagingInput } from './release.mjs';

test('signed packaging requires an explicit input file', async () => {
  await assert.rejects(readPackagingInput(), /<package-input\.json>/);
});

test('packaging reads plugin metadata from the supplied file without a release archive', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'islune-release-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'signed packages.json');
  const change = { hostVersionRange: '>=0.1.0', fixed: ['修复搜索'] };
  await writeFile(
    file,
    JSON.stringify({ plugins: { notes: change, whiteboard: { hostVersionRange: '>=0.1.0' } } }),
  );
  assert.deepEqual(await readPackagingInput(file), {
    notes: {
      hostVersionRange: '>=0.1.0',
      changes: { added: [], fixed: ['修复搜索'], other: [] },
    },
    whiteboard: {
      hostVersionRange: '>=0.1.0',
      changes: { added: [], fixed: [], other: [] },
    },
  });
});
