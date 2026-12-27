import { expect, it } from 'vitest';
import { createPluginContext, type DatabaseStep, type Json } from '@islune/plugin-sdk';
import { convertFragment } from './conversion';

function fixture(converted: Json = {}) {
  const steps: DatabaseStep[] = [];
  const database = createPluginContext((encoded) => {
    const { operation, requestId, payload } = JSON.parse(encoded);
    if (operation === 'resources.discover')
      return JSON.stringify({
        apiVersion: '1.x',
        ok: true,
        requestId,
        data: [
          { pluginId: 'org.example.sink', resourceType: payload.type, actions: payload.actions },
        ],
      });
    if (operation === 'database.transaction') steps.push(...payload.operations);
    else expect(operation).toBe('database.select');
    const row = {
      version: 3,
      title: '',
      content: 'One\r\n\r\nTwo',
      tags: ['tag'],
      converted_to: converted,
    };
    return JSON.stringify({ apiVersion: '1.x', ok: true, requestId, data: [row] });
  });
  return { database, steps };
}

it('converts paragraphs and references in one guarded write', () => {
  const { database, steps } = fixture();
  const result = convertFragment(database, { id: 'a', target: 'note' });
  expect(steps).toMatchObject([
    { operation: 'check', id: 'a', expectedVersion: 3 },
    {
      operation: 'createResource',
      resource: 'documents',
      provider: 'org.example.sink',
      linkFrom: { resource: 'items', id: 'a' },
      values: {
        title: 'One',
        content: {
          content: [
            { type: 'paragraph', content: [{ text: 'One' }] },
            { type: 'paragraph' },
            { type: 'paragraph', content: [{ text: 'Two' }] },
          ],
        },
      },
    },
    { operation: 'update', id: 'a', expectedVersion: 3, values: { status: 'converted' } },
  ]);
  if (steps[1].operation !== 'createResource') throw new Error();
  expect(result).toMatchObject({ reference: { resourceId: steps[1].values.id } });
});

it('keeps the first reference when retried', () => {
  const reference = { resourceId: 'existing' };
  const { database, steps } = fixture({ note: reference });
  expect(convertFragment(database, { id: 'a', target: 'note' })).toEqual({
    reference,
    alreadyConverted: true,
  });
  expect(steps).toHaveLength(0);
});

it('uses an append only for an existing board', () => {
  const { database, steps } = fixture();
  convertFragment(database, { id: 'a', target: 'whiteboard', targetId: 'b' });
  expect(steps[1]).toMatchObject({
    operation: 'appendResource',
    id: 'b',
    field: 'elements',
    value: { type: 'text' },
  });
  expect(() => convertFragment(database, { id: 'a', target: 'task', targetId: 'b' })).toThrow();
});

it.each(['task', 'whiteboard'] as const)('creates a new %s from a fragment', (target) => {
  const { database, steps } = fixture();
  convertFragment(database, { id: 'a', target });
  expect(steps[1]).toMatchObject({
    operation: 'createResource',
    values:
      target === 'task'
        ? { tags: ['tag'], description: 'One\r\n\r\nTwo' }
        : { elements: [{ type: 'text' }] },
  });
});

it('does not write to a different provider when the selected one is unavailable', () => {
  const { database, steps } = fixture();
  expect(() =>
    convertFragment(database, { id: 'a', target: 'task', provider: 'org.example.absent' }),
  ).toThrow();
  expect(steps).toHaveLength(0);
});
