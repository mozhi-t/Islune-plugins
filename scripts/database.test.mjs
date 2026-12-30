import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { parseDatabaseSchema } from '../packages/plugin-protocol/src/database.ts';

const root = new URL('../plugins/official/', import.meta.url);
const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
const optional = async (file) =>
  read(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
const released = new Set(['task-list', 'fragments', 'whiteboard', 'notes', 'subscriptions']);

for (const entry of await readdir(root, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const name = entry.name;
  const dir = new URL(name + '/', root);
  test(name + ' accepts records from the last released database', async () => {
    const manifest = await read(new URL('manifest.json', dir));
    const metadata = await read(new URL('package.json', dir));
    assert.equal(metadata.version, manifest.version);
    const schema = await optional(new URL('database/schema.json', dir));
    const previous = await optional(new URL('database/schema.previous.json', dir));
    if (!schema && !previous && !released.has(name)) return;
    const next = parseDatabaseSchema(schema, previous);
    if (next.tables.length || next.migrations?.length)
      assert.ok(manifest.permissions.includes('storage.own'));
    if (next.migrations?.length) assert.notEqual(manifest.systemVersion, '1.0');
    if (!released.has(name)) return;
    assert.ok(previous && next.schemaVersion > previous.schemaVersion);
    assert.equal(next.syncFrom, 1);
    const steps = next.migrations.flatMap((migration) => migration.steps);
    const field = (table, key) =>
      next.tables.find((t) => t.name === table).columns.find((c) => c.name === key);
    if (name === 'task-list') {
      for (const column of ['legacy_event', 'event_id']) {
        assert.equal(field('tasks', column), undefined);
        assert.ok(
          steps.some((s) => s.op === 'retireColumn' && s.table === 'tasks' && s.column === column),
        );
      }
      assert.equal(next.procedures.upgradeRecord, 'upgrade_record');
    }
    if (name === 'subscriptions') assert.equal(field('services', 'auto_renew').default, 0);
    if (name === 'fragments') {
      assert.equal(next.procedures.upgradeRecord, 'upgrade_record');
      assert.equal(next.tables.find((t) => t.name === 'item_tags').derived, true);
    }
    if (name === 'notes') {
      assert.equal(field('documents', 'history_enabled').default, 1);
      assert.ok(
        steps.some(
          (s) =>
            s.op === 'set' &&
            s.table === 'revisions' &&
            s.column === 'result_content' &&
            s.whenNull,
        ),
      );
    }
  });
}
