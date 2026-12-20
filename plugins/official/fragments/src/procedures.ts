import { procedure, type Change, type DataRow } from '@islune/plugin-sdk';
import { readFragment, fragmentValues, type FragmentDocument } from './desktop/fragment-model';

function validate(document: FragmentDocument) {
  if (
    document.format !== 'islune.fragment' ||
    document.version !== 1 ||
    document.doc?.type !== 'doc'
  )
    throw new Error('不支持的碎片笔记格式');
  let left = 20000;
  function visit(node: FragmentDocument['doc'], depth: number) {
    if (depth > 32 || --left < 0) throw new Error('内容过大或层级过深');
    if (
      ![
        'doc',
        'paragraph',
        'bulletList',
        'orderedList',
        'listItem',
        'blockquote',
        'text',
        'fragmentTag',
        'hardBreak',
      ].includes(node.type ?? '')
    )
      throw new Error('不支持的段落格式');
    if (node.type === 'text' && typeof node.text !== 'string') throw new Error('文字内容无效');
    for (const mark of node.marks ?? []) {
      if (!['bold', 'italic', 'underline', 'strike', 'link'].includes(mark.type))
        throw new Error('不支持的文字格式');
      if (mark.type === 'link' && !/^(https?:\/\/|mailto:)/.test(mark.attrs?.href ?? ''))
        throw new Error('链接地址无效');
    }
    if (node.type === 'fragmentTag') {
      const path = node.attrs?.path;
      if (
        typeof path !== 'string' ||
        !path.trim() ||
        path.length > 1024 ||
        path.split('/').some((part) => !part)
      )
        throw new Error('标签路径无效');
    }
    for (const child of node.content ?? []) visit(child, depth + 1);
  }
  visit(document.doc, 0);
}

export function on_item_write() {
  procedure<Change>((_, { before, values, id, operation }) => {
    if (operation === 'delete' || operation === 'restore') return values;
    const row: DataRow = { ...before, ...values, id };
    const document =
      values.document ??
      (values.content == null ? before?.document : null) ??
      readFragment({ ...row, id, document: null });
    validate(document as unknown as FragmentDocument);
    const fields = fragmentValues({
      document: document as unknown as FragmentDocument,
      attachmentIds: Array.isArray(row.attachment_ids) ? row.attachment_ids.map(String) : [],
    });
    return { ...values, ...fields };
  });
}

export function index_item() {
  procedure<{ row: DataRow }>((tx, { row }) => {
    const id = String(row.id);
    const tags = new Map<string, DataRow>();
    const links: DataRow[] = [];
    if (!row.deleted_at && !row.purged_at) {
      const paths = Array.isArray(row.tags) ? row.tags : [];
      for (const path of new Set(paths.map(String))) {
        let parent: string | null = null;
        let prefix = '';
        for (const name of path.split('/')) {
          prefix = prefix ? prefix + '/' + name : name;
          const key = tx.hash(prefix);
          tags.set(key, { id: key, path: prefix, name, parent_id: parent });
          parent = key;
        }
        links.push({ id: tx.hash(id + '\0' + path), item_id: id, tag_id: parent });
      }
    }
    if (tags.size) tx.upsert('tags', [...tags.values()]);
    tx.replace('item_tags', 'item_id', id, links);
  });
}

export function capture_text() {
  procedure<{ payload: { text: string } }>((tx, { payload }) => {
    const text = payload.text.trim();
    if (!text) throw new Error('内容不能为空');
    const id = tx.newId();
    tx.write([
      { operation: 'insert', table: 'items', values: { id, content: text, status: 'inbox' } },
    ]);
    return { id };
  });
}

export function upgrade_data() {
  procedure<{ previousVersion: number }>((tx, { previousVersion }) => {
    if (previousVersion > 5) return;
    const records = tx.scan('items', { includeDeleted: true });
    tx.write(
      records
        .filter((row) => !row.purged_at && !row.document)
        .map((row) => ({
          operation: 'update',
          table: 'items',
          id: String(row.id),
          values: { content: row.content, tags: row.tags },
          includeDeleted: true,
        })),
    );
  });
}

export function upgrade_record() {
  procedure<{ payload: { table: string; row: DataRow } }>((_, { payload: { table, row } }) => {
    if (table !== 'items' || row.document || row.purged_at) return {};
    const document = readFragment({ ...row, id: String(row.id) });
    validate(document);
    return fragmentValues({
      document,
      attachmentIds: Array.isArray(row.attachment_ids) ? row.attachment_ids.map(String) : [],
    });
  });
}
