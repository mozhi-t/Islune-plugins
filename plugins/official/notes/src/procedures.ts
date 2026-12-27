import {
  procedure,
  PluginApiError,
  type TransactionContext as Tx,
  type Change,
  type DataRow,
  type LocalWrite,
  type Json,
} from '@islune/plugin-sdk';
import { readNote, type NoteBlock, type NoteDocument } from './desktop/note-format';

function blocks(doc: NoteDocument) {
  const map = new Map<string, { block: NoteBlock; parent: string }>();
  function visit(nodes: NoteBlock[], parent: string) {
    for (const block of nodes) {
      if (block.id.length > 256) throw new Error('段落标识太长');
      map.set(block.id, { block, parent });
      visit(block.children, block.id);
    }
  }
  visit(doc.blocks, '');
  return map;
}
function comparable(block: NoteBlock, structure: boolean) {
  const attrs = Object.fromEntries(
    Object.entries(block.attrs).filter(
      ([key, value]) =>
        value != null &&
        key !== 'bookmarked' &&
        !(key === 'textAlign' && value === 'left') &&
        !(value === 1 && ['start', 'rowspan', 'colspan'].includes(key)) &&
        !(key === 'checked' && !value),
    ),
  );
  return JSON.stringify([
    block.type,
    attrs,
    block.inlines,
    structure ? block.children.map((child) => child.id) : null,
  ]);
}
type Blocks = ReturnType<typeof blocks>;
function summary(old: Blocks, next: Blocks) {
  function ranks(a: Blocks, b: Blocks) {
    const counts = new Map<string, number>(),
      results = new Map<string, number>();
    for (const [id, { parent }] of a)
      if (b.get(id)?.parent === parent) {
        const rank = counts.get(parent) ?? 0;
        results.set(id, rank);
        counts.set(parent, rank + 1);
      }
    return results;
  }
  const left = ranks(old, next),
    right = ranks(next, old);
  let added = 0,
    modified = 0,
    moved = 0;
  for (const [id, { block, parent }] of next) {
    const previous = old.get(id);
    if (!previous) {
      added++;
      continue;
    }
    if (previous.parent !== parent || left.get(id) !== right.get(id)) moved++;
    if (comparable(previous.block, false) !== comparable(block, false)) modified++;
  }
  return { added, deleted: old.size - next.size + added, modified, moved };
}
function folder(tx: Tx, e: Change) {
  if (e.operation === 'delete' && e.before) {
    const root = e.before.parent_id;
    const parent =
      root && root !== e.id && tx.select('folders', { where: { id: root } }).length ? root : null;
    for (const [table, field] of [
      ['documents', 'folder_id'],
      ['folders', 'parent_id'],
    ]) {
      const rows = tx.scan(table, {
        where: { [field]: e.id },
        fields: ['id'],
        includeDeleted: table === 'documents',
      });
      tx.write(
        rows.map((row) => ({
          operation: 'update',
          table,
          id: String(row.id),
          includeDeleted: table === 'documents',
          values: { [field]: parent },
        })),
      );
    }
  }
  const visited = new Set([e.id]);
  let parent = e.values.parent_id;
  while (parent) {
    if (typeof parent !== 'string' || visited.has(parent))
      throw new Error('不能移入自身或下级分组');
    visited.add(parent);
    const [row] = tx.select('folders', { where: { id: parent } });
    if (!row) throw new Error('目标分组不存在');
    parent = row.parent_id;
  }
  return e.values;
}
const asJson = (data: unknown) => data as Json;
export function save(tx: Tx, e: Change) {
  if (e.table === 'folders') return folder(tx, e);
  const { id, values, before, operation } = e;
  const merge = operation === 'merge';
  if (
    !merge &&
    before?.locked === 1 &&
    ['title', 'content', 'tags', 'plain_text', 'import_markdown'].some(
      (k) => k in values && JSON.stringify(values[k]) !== JSON.stringify(before[k]),
    )
  )
    throw new PluginApiError('NOTE_LOCKED', '笔记已锁定，请先解锁再修改');
  if ('history_enabled' in values && values.history_enabled !== 0 && values.history_enabled !== 1)
    throw new Error('历史记录开关只接受 0 或 1');
  if ('locked' in values && ![0, 1].includes(Number(values.locked)))
    throw new Error('锁定状态无效');
  if (operation === 'delete' || operation === 'restore') return values;
  const history =
    before?.history_enabled !== 0 &&
    values.history_enabled !== 0 &&
    tx.setting('historyEnabled') === true;
  if (operation === 'insert' && !('content' in values)) values.content = {};
  if (!history && !('content' in values)) return values;
  const previous = readNote(before?.content, id);
  const current = 'content' in values ? readNote(values.content, id) : previous;
  const old = blocks(previous),
    next = blocks(current);
  const writes: LocalWrite[] = [];
  if (!merge && 'content' in values) {
    const bucket = 'versions:' + id;
    const versions = tx.local<number>(bucket);
    if (!Object.keys(versions).length) {
      for (const row of tx.scan('block_revisions', {
        fields: ['block_id', 'revision'],
        where: { document_id: id },
      })) {
        const key = String(row.block_id);
        versions[key] = Math.max(versions[key] || 0, Number(row.revision));
      }
    }
    function snapshot(block: NoteBlock, kind: string) {
      if (history)
        writes.push({
          operation: 'insert',
          table: 'block_revisions',
          values: {
            document_id: id,
            block_id: block.id,
            revision: block.revision,
            operation: kind,
            snapshot: asJson(block),
          },
        });
    }
    for (const [key, { block }] of old) {
      if (!versions[key]) snapshot(block, 'create');
      versions[key] = Math.max(Number(block.revision) || 1, Number(versions[key]) || 0);
    }
    const lines: string[] = [];
    for (const [key, { block }] of next) {
      const prior = old.get(key)?.block;
      const changed = !prior || comparable(block, true) !== comparable(prior, true);
      const baseline = Number(versions[key]) || 0;
      block.revision = changed ? baseline + 1 : Math.max(1, baseline);
      versions[key] = block.revision;
      if (changed) snapshot(block, baseline ? 'update' : 'create');
      const text = block.inlines
        .map((run) => (run.type === 'hardBreak' ? '\n' : (run.text ?? '')))
        .join('');
      if (text) lines.push(text);
    }
    for (const [key, { block }] of old)
      if (!next.has(key)) {
        versions[key]++;
        snapshot({ ...block, revision: versions[key] }, 'delete');
      }
    tx.merge(bucket, versions);
    values.content = asJson(current);
    values.plain_text = lines.join('\n');
  }
  if (history) {
    const delta = summary(old, next);
    const source = (e.context as DataRow | null)?.source;
    const event = merge
      ? 'merge'
      : !before
        ? 'create'
        : source
          ? 'restore'
          : Object.values(delta).some(Boolean)
            ? 'edit'
            : 'metadata';
    const shared = {
      document_id: id,
      title: before?.title ?? values.title ?? '',
      content: asJson(previous),
      plain_text: before?.plain_text ?? values.plain_text ?? '',
    };
    if (
      before &&
      event !== 'metadata' &&
      !tx.select('revisions', {
        fields: ['id'],
        where: { document_id: id },
        conditions: [
          { field: 'operation', op: 'ne', value: 'metadata' },
          { field: 'result_content', op: 'ne', value: null },
        ],
        limit: 1,
      }).length
    ) {
      writes.push({
        operation: 'insert',
        table: 'revisions',
        values: {
          ...shared,
          document_version: before.version,
          operation: 'baseline',
          result_content: asJson(previous),
          summary: summary(old, old),
        },
      });
    }
    writes.push({
      operation: 'insert',
      table: 'revisions',
      values: {
        ...shared,
        document_version: Number(before?.version ?? 0) + 1,
        operation: event,
        result_content: asJson(current),
        source_revision_id: source ?? null,
        summary: delta,
      },
    });
    tx.write(writes);
  }
  return values;
}
export function before_save() {
  procedure<Change>(save);
}

export function history(
  tx: Tx,
  { action, payload: p }: { action: string; payload: DataRow },
): unknown {
  if (action === 'snapshots') {
    if (Array.isArray(p.ids)) {
      const result = history(tx, { action: 'clear', payload: { documentIds: p.ids } }) as {
        deleted: number;
      };
      return { message: `已删除 ${result.deleted} 条历史快照记录` };
    }
    const page = history(tx, { action: 'inventory', payload: p }) as {
      items: { id: string; title: string; count: number; lastSnapshot: string }[];
      hasMore: boolean;
    };
    return {
      items: page.items.map((row) => ({
        id: row.id,
        title: row.title,
        cells: [row.count, { date: row.lastSnapshot }],
      })),
      hasMore: page.hasMore,
      columns: ['笔记', '快照数', '最近快照'],
      action: '删除所选快照',
      warning: '将永久删除所选笔记的历史快照。笔记正文会保留。',
    };
  }
  if (action === 'restore') {
    const id = String(p.documentId);
    const [doc] = tx.select('documents', { where: { id } });
    const [source] = tx.select('revisions', { where: { id: p.revisionId, document_id: id } });
    if (!doc || !source) throw new Error('找不到笔记或快照');
    if (!Number.isSafeInteger(p.expectedVersion) || doc.version !== p.expectedVersion)
      throw new PluginApiError('VERSION_CONFLICT', '笔记已变更，请重新打开');
    if (doc.locked === 1) throw new PluginApiError('NOTE_LOCKED', '笔记已锁定');
    if (source.result_content == null) throw new Error('历史记录缺少保存结果');
    const body = readNote(source.result_content, id);
    const current = blocks(readNote(doc.content, id));
    for (const [key, { block }] of blocks(body))
      block.attrs.bookmarked = current.get(key)?.block.attrs.bookmarked ?? false;
    tx.write([
      {
        operation: 'update',
        table: 'documents',
        id,
        expectedVersion: Number(doc.version),
        context: { source: p.revisionId },
        values: { content: asJson(body), import_markdown: '' },
      },
    ]);
    return tx.select('documents', { where: { id } })[0];
  }
  if (action === 'rebalance') {
    const steps = p.operations as DataRow[];
    if (!Array.isArray(steps) || steps.length > 10000) throw new Error('目录过大');
    const updates: LocalWrite[] = [];
    for (const step of steps) {
      const table = String(step.table);
      if (!['folders', 'documents'].includes(table)) throw new Error('目录无效');
      if (step.operation === 'check') {
        const [row] = tx.select(table, { where: { id: step.id }, fields: ['version'] });
        if (row?.version !== step.expectedVersion) throw new Error('目录已变化');
      } else if (
        step.operation === 'update' &&
        Object.keys(step.values as DataRow).every((k) =>
          ['sort_order', 'parent_id', 'folder_id'].includes(k),
        )
      ) {
        updates.push({
          operation: 'update',
          table,
          id: String(step.id),
          expectedVersion: Number(step.expectedVersion),
          values: step.values as DataRow,
        });
      } else throw new Error('目录操作无效');
    }
    tx.write(updates);
    return true;
  }
  const tables = ['block_revisions', 'revisions'];
  if (action === 'clear') {
    if (!Array.isArray(p.documentIds) || p.documentIds.length > 2500) throw new Error('请选择笔记');
    let deleted = 0;
    for (const id of new Set(p.documentIds)) {
      if (typeof id !== 'string' || !id) throw new Error('笔记标识无效');
      for (const table of tables) {
        const rows = tx.scan(table, {
          fields: table === 'revisions' ? ['id'] : ['id', 'block_id', 'revision'],
          where: { document_id: id },
        });
        if (table === 'block_revisions') {
          const versions = tx.local<number>('versions:' + id);
          for (const row of rows) {
            const key = String(row.block_id);
            versions[key] = Math.max(versions[key] || 0, Number(row.revision));
          }
          tx.merge('versions:' + id, versions);
        }
        tx.write(rows.map((row) => ({ operation: 'purge', table, id: String(row.id) })));
        deleted += rows.length;
      }
    }
    return { deleted };
  }
  const titles = new Map(
    tx
      .scan('documents', { fields: ['id', 'title'], includeDeleted: true })
      .map((r) => [r.id, r.title]),
  );
  const grouped = new Map<
    string,
    { id: string; title: string; lastSnapshot: string; count: number }
  >();
  for (const table of tables) {
    for (const r of tx.scan(table, {
      fields: [
        'document_id',
        'created_at',
        'operation',
        ...(table === 'revisions' ? ['title'] : []),
      ],
    })) {
      if (r.operation === 'metadata') continue;
      const id = String(r.document_id);
      const row = grouped.get(id) ?? {
        id,
        title: String(titles.get(id) || ''),
        lastSnapshot: '',
        count: 0,
      };
      if (!row.title && r.title) row.title = String(r.title);
      row.count++;
      if (row.lastSnapshot < String(r.created_at)) row.lastSnapshot = String(r.created_at);
      grouped.set(id, row);
    }
  }
  const start = Math.max(0, Number(p.offset) || 0);
  const query = String(p.search ?? '')
    .trim()
    .toLowerCase();
  const items = [...grouped.values()]
    .map((r) => ({ ...r, title: r.title || '未命名笔记' }))
    .filter((r) => r.title.toLowerCase().includes(query))
    .sort((a, b) => b.lastSnapshot.localeCompare(a.lastSnapshot) || a.id.localeCompare(b.id));
  return { items: items.slice(start, start + 50), hasMore: items.length > start + 50 };
}
export function snapshots() {
  procedure(history);
}

export function capture_text() {
  procedure<{ payload: { text: string } }>((tx, { payload }) => {
    const text = payload.text.trim();
    if (!text) throw new Error('内容不能为空');
    const id = tx.newId();
    tx.write([
      {
        operation: 'insert',
        table: 'documents',
        values: {
          id,
          title: Array.from(text.split('\n')[0]).slice(0, 100).join(''),
          content: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          },
        },
      },
    ]);
    return { id };
  });
}

export function recent_items() {
  procedure<{ action: string; payload?: { entries?: DataRow[] } }>((tx, { action, payload }) => {
    if (action === 'visits' && Array.isArray(payload?.entries))
      tx.merge('visits', { entries: payload.entries.slice(0, 100) });
    const entries = tx.local<DataRow[]>('visits').entries ?? [];
    if (action === 'visits') return entries;
    return entries.slice(0, 8).flatMap(({ id }) => {
      if (typeof id !== 'string') return [];
      const [row] = tx.select('documents', {
        where: { id },
        fields: ['id', 'title', 'plain_text'],
      });
      return row
        ? [
            {
              id,
              title: row.title || '未命名笔记',
              excerpt: String(row.plain_text ?? '').slice(0, 90),
              resourceType: 'documents',
            },
          ]
        : [];
    });
  });
}

export function attachment_metadata() {
  procedure<{ payload: DataRow }>((tx, { payload }) => {
    const policy = tx.setting('attachmentName');
    if (policy === 'date') return { prefix: payload.date };
    if (policy === 'title' && payload.resourceId) {
      const [doc] = tx.select('documents', { where: { id: String(payload.resourceId) }, limit: 1 });
      return { prefix: doc?.title ?? null };
    }
    return {};
  });
}
