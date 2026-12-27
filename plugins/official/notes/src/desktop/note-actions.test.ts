import { it, expect } from 'vitest';
import { planMove } from './note-actions';

const folders = [
  { id: 'parent', version: 3 },
  { id: 'child', parent_id: 'parent', version: 1 },
];

it('checks parents and neighbors before moving a document', () => {
  const docs = [
    { id: 'a', version: 2 },
    { id: 'b', version: 3, folder_id: 'child', sort_order: 1024 },
  ];
  const steps = planMove(folders, docs, { kind: 'note', id: 'a', parentId: 'child' });
  expect(steps.map((s) => s.operation)).toEqual(['check', 'check', 'check', 'update']);
  expect(steps.at(-1)).toMatchObject({
    id: 'a',
    expectedVersion: 2,
    values: { folder_id: 'child', sort_order: 2048 },
  });
});

it('rejects cycles and missing anchors before dispatch', () => {
  expect(() =>
    planMove(folders, [], { kind: 'folder', id: 'parent', parentId: 'child' }),
  ).toThrow();
  expect(() =>
    planMove(folders, [], {
      kind: 'folder',
      id: 'child',
      parentId: null,
      before: { kind: 'folder', id: 'missing' },
    }),
  ).toThrow();
});
