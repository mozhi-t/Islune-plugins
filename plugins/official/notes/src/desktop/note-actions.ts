import {
  call,
  db,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import type { DatabaseStep } from '@workspace/plugin-sdk';
import type { HistoryPage, HistoryEvent } from './note-history';
import { sortTreeEntries, treeEntries, type NoteMove } from './note-tree';

const plugin = 'official.notes';

export async function historyPage({
  documentId,
  from,
  to,
  cursor,
  limit = 100,
}: {
  documentId: string;
  from?: string;
  to?: string;
  cursor?: HistoryPage['cursor'];
  limit?: number;
}): Promise<HistoryPage> {
  if (from && to && from > to) throw new Error('开始时间不能晚于结束时间');
  const rows = (await db.select(plugin, 'revisions', {
    where: { document_id: documentId },
    fields: ['id', 'created_at', 'operation', 'document_version', 'summary'],
    conditions: [
      { field: 'operation', op: 'ne', value: 'metadata' },
      ...(from ? [{ field: 'created_at', op: 'gte', value: from }] : []),
      ...(to ? [{ field: 'created_at', op: 'lte', value: to }] : []),
    ],
    orderBy: ['created_at', 'document_version'],
    descending: true,
    after: cursor ? { id: cursor.id, value: [cursor.time, cursor.version] } : undefined,
    limit: limit + 1,
  })) as HistoryEvent[];
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    cursor:
      rows.length > limit && last
        ? { id: last.id, time: last.created_at, version: last.document_version }
        : null,
  };
}

async function positions(table: string, field: string) {
  const rows: Row[] = [];
  for (;;) {
    const last = rows.at(-1);
    const page = await db.select(plugin, table, {
      fields: ['id', 'version', 'sort_order', 'created_at', field],
      orderBy: 'id',
      after: last ? { id: last.id } : undefined,
      limit: 500,
    });
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

type Move = Omit<NoteMove, 'before'> & { before?: NoteMove['before'] };
export function planMove(folders: Row[], documents: Row[], move: Move): DatabaseStep[] {
  const table = (kind: string) => (kind === 'folder' ? 'folders' : 'documents');
  const field = move.kind === 'folder' ? 'parent_id' : 'folder_id';
  const source = (move.kind === 'folder' ? folders : documents).find((row) => row.id === move.id);
  if (!source) throw new Error('移动对象已删除');
  const steps: DatabaseStep[] = [];
  const visited = new Set<string>();
  const byId = new Map(folders.map((row) => [row.id, row]));
  for (let id = move.parentId; id;) {
    if (visited.has(id) || (move.kind === 'folder' && id === move.id))
      throw new Error('不能移入自身或下级分组');
    visited.add(id);
    const parent = byId.get(id);
    if (!parent) throw new Error('目标分组不存在');
    steps.push({
      operation: 'check',
      table: 'folders',
      id,
      expectedVersion: Number(parent.version),
    });
    id = String(parent.parent_id ?? '') || null;
  }
  const siblings = sortTreeEntries(
    treeEntries(folders, documents).filter(
      (entry) =>
        entry.kind !== 'ungrouped' &&
        entry.row !== source &&
        (move.parentId
          ? entry.parent === move.parentId
          : entry.kind === move.kind && !entry.row?.[field]),
    ),
  );
  const slot = move.before
    ? siblings.findIndex((e) => e.kind === move.before?.kind && e.id === move.before?.id)
    : siblings.length;
  if (slot < 0) throw new Error('目标位置已变化，请重试');
  const prev = siblings[slot - 1],
    next = siblings[slot];
  const left = Number(prev?.row?.sort_order ?? 0);
  const right = Number(next?.row?.sort_order ?? 0);
  const position = !next ? left + 1024 : !prev ? right - 1024 : Math.floor((left + right) / 2);
  const write = (kind: string, row: Row, order: number) => {
    steps.push({
      operation: 'update',
      table: table(kind),
      id: row.id,
      expectedVersion: Number(row.version),
      values: { sort_order: order, ...(row === source ? { [field]: move.parentId } : {}) },
    });
  };
  if (Number.isSafeInteger(position) && (!prev || left < position) && (!next || position < right)) {
    for (const neighbor of [prev, next])
      if (neighbor)
        steps.push({
          operation: 'check',
          table: table(neighbor.kind),
          id: neighbor.id,
          expectedVersion: Number(neighbor.row!.version),
        });
    write(move.kind, source, position);
  } else {
    siblings.forEach((entry, i) => {
      const order = (i + (i >= slot ? 2 : 1)) * 1024;
      if (entry.row?.sort_order !== order) write(entry.kind, entry.row!, order);
    });
    write(move.kind, source, (slot + 1) * 1024);
  }
  return steps;
}

export const noteActions = {
  changeNoteTrash: (id: string, operation: 'delete' | 'restore' | 'purge', version?: number) =>
    call<Row>('database_request', {
      pluginId: 'official.notes',
      operation,
      payload: { table: 'documents', where: { id, ...(version === undefined ? {} : { version }) } },
    }),
  restoreNoteHistory: (documentId: string, revisionId: string, expectedVersion: number) =>
    call<Row>('database_request', {
      pluginId: 'official.notes',
      operation: 'notes.restoreHistory',
      payload: { documentId, revisionId, expectedVersion },
    }),
  noteHistory: historyPage,
  async noteHistoryDetail(documentId: string, id: string) {
    const [row] = await db.select(plugin, 'revisions', {
      where: { document_id: documentId, id },
      limit: 1,
    });
    if (!row) throw new Error('历史记录不存在');
    return row;
  },
  async reorderNotes(move: Move) {
    const [folders, documents] = await Promise.all([
      positions('folders', 'parent_id'),
      positions('documents', 'folder_id'),
    ]);
    const operations = planMove(folders, documents, move);
    if (operations.length > 128) {
      // Older vaults can have hundreds of identical positions. Keep this rare
      // rebalance atomic until the host supports larger bounded transactions.
      return call('database_request', {
        pluginId: plugin,
        operation: 'notes.reorder',
        payload: move,
      });
    }
    return db.transaction(plugin, operations);
  },
};
