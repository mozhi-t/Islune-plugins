import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { batchTag, releaseNotes, samePackageTarget, sha256, validateBatch } from './release.mjs';

const example = new URL('../releases/2026-12-13-example/', import.meta.url);
const read = (name) => readFile(new URL(name, example), 'utf8');
const batch = JSON.parse(await read('manifest.json'));
const catalogText = await read('official-plugins.json');
const catalog = JSON.parse(catalogText);
const previous = {
  ...catalog,
  releaseTag: 'plugins-2026-12-12',
  plugins: catalog.plugins.map((entry) => ({ ...entry, version: '1.0.1' })),
};

test('date tags only accept an actual calendar day', () => {
  assert.equal(batchTag('2028-02-29'), 'plugins-2028-02-29');
  for (const date of ['2026-02-29', '2026-13-12', '0000-12-12', '2026-1-1', null]) {
    assert.throws(() => batchTag(date), /real release date/);
  }
});

test('a partial batch only increases versions for plugins in the source manifest', () => {
  const result = validateBatch(batch, catalog, batch.releaseDate, previous);
  assert.deepEqual([...result.changed], ['official.notes', 'official.whiteboard']);
  assert.equal(result.entries.size, catalog.plugins.length);
  assert.throws(() => validateBatch(batch, catalog, batch.releaseDate, catalog), /later/);
  assert.throws(
    () =>
      validateBatch(batch, catalog, batch.releaseDate, {
        ...previous,
        releaseTag: null,
      }),
    /first release/,
  );
  const missingChange = { ...batch, plugins: [batch.plugins[0]] };
  assert.throws(
    () => validateBatch(missingChange, catalog, batch.releaseDate, previous),
    /official.whiteboard must increase its version exactly when listed/,
  );
});

test('the full attachment and grouped release notes examples match the source example', async () => {
  const attachment = JSON.parse(await read('attachment-manifest.example.json'));
  assert.equal(attachment.version, batch.version);
  assert.equal(attachment.officialCatalogSha256, sha256(catalogText));
  assert.deepEqual(
    attachment.plugins.map((entry) => entry.id),
    catalog.plugins.map((entry) => entry.id),
  );
  assert.equal(attachment.plugins.find((entry) => entry.id === 'official.fragments').changes, null);
  const { entries } = validateBatch(batch, catalog, batch.releaseDate, previous);
  const notes = releaseNotes(batch, entries);
  assert.match(notes, /### 笔记 · v1\.0\.2/);
  assert.match(notes, /### Whiteboard · v1\.0\.2/);
  assert.doesNotMatch(notes, /### Fragments|下载|Downloads/);
  const sample = await readFile(new URL('../releases/RELEASE.example.md', import.meta.url), 'utf8');
  assert.equal(sample.replaceAll('\r\n', '\n'), '# ' + batch.version + '\n\n' + notes);
});

test('the signed catalog accepts new plugins with explicit release entries and rejects duplicates', () => {
  const id = 'official.library';
  const extra = { ...catalog.plugins[0], id };
  const next = { ...catalog, plugins: [...catalog.plugins, extra] };
  const expanded = {
    ...batch,
    plugins: [...batch.plugins, { ...batch.plugins[0], id }],
  };
  assert.throws(() => validateBatch(batch, next, batch.releaseDate, previous), /is new/);
  assert.ok(validateBatch(expanded, next, batch.releaseDate, previous).entries.has(id));
  assert.throws(() =>
    validateBatch(
      expanded,
      { ...next, plugins: [...next.plugins, extra] },
      batch.releaseDate,
      previous,
    ),
  );
});

test('a release needs the supported system version and a strictly higher package version', () => {
  const same = {
    ...batch,
    plugins: [{ ...batch.plugins[0], version: '1.0.1' }],
  };
  assert.throws(
    () =>
      validateBatch(same, { ...catalog, plugins: previous.plugins }, batch.releaseDate, previous),
    /must increase/,
  );
  for (const systemVersion of [undefined, '99.0']) {
    const invalid = {
      ...catalog,
      plugins: catalog.plugins.map((entry) => ({ ...entry, systemVersion })),
    };
    assert.throws(() => validateBatch(batch, invalid, batch.releaseDate, previous));
  }
});
test('platform restrictions are part of a versioned release and default to both devices', () => {
  const withPlatforms = (id, platforms) => ({
    ...catalog,
    plugins: catalog.plugins.map((item) => (item.id === id ? { ...item, platforms } : item)),
  });
  const check = (id, platforms) =>
    validateBatch(batch, withPlatforms(id, platforms), batch.releaseDate, previous);
  assert.doesNotThrow(() => check('official.whiteboard', ['desktop']));
  const unchanged = catalog.plugins.find(
    (item) => !batch.plugins.some((entry) => entry.id === item.id),
  ).id;
  assert.doesNotThrow(() => check(unchanged, ['mobile', 'desktop']));
  assert.throws(() => check(unchanged, ['mobile']), /must increase/);
  for (const platforms of [[], ['desktop', 'desktop'], ['android'], null]) {
    assert.throws(() => check('official.whiteboard', platforms));
  }
});
test('reusing a signed archive must preserve its actual device support', () => {
  const next = { id: 'example.test', version: '1.0.1', systemVersion: '1.1' };
  const phone = { ...next, platforms: ['mobile'] };
  const desktop = { ...next, platforms: ['desktop'] };
  assert.ok(samePackageTarget({ ...next, platforms: ['mobile', 'desktop'] }, next));
  assert.ok(samePackageTarget(desktop, desktop));
  for (const prior of [
    undefined,
    next,
    phone,
    { ...next, platforms: null },
    { ...next, platforms: ['desktop', 'desktop'] },
  ]) {
    assert.equal(samePackageTarget(prior, desktop), false);
  }
  assert.equal(samePackageTarget(desktop, next), false);
  assert.equal(samePackageTarget({ ...phone, version: '1.0.0' }, phone), false);
  assert.equal(samePackageTarget({ ...phone, systemVersion: '1.0' }, phone), false);
});

test('official package sources have no historical workspace payload', async () => {
  for (const source of ['../scripts/release.mjs', '../packages/plugin-cli/src/cli.mjs'])
    assert.doesNotMatch(
      await readFile(new URL(source, import.meta.url), 'utf8'),
      /workspace-archive|workspace-v0/,
    );
});
