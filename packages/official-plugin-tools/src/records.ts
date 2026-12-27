import { createPluginContext, input, output, type Json } from '@islune/plugin-sdk';

type RecordSource = { table: string; label: string; title: string; pageId: string };

export function createRecordPlugin({ table, label, title, pageId }: RecordSource) {
  const host = createPluginContext();
  // Project summaries in the database so document bodies and drawing data
  // never cross the WASM bridge for a title-only request.
  const records = (limit: number, fields?: string[]) =>
    host.database.select<Record<string, Json>>({ table, limit, fields });

  return {
    list_records: () => output(records(50)),
    save_record: () => {
      const { id, value } = input<{ id?: string; value: string }>();
      const data = { [label]: value.trim() };
      if (!data[label] || data[label].length > 5000) throw new Error('请输入有效的内容');
      output(id ? host.database.update(table, id, data) : host.database.insert(table, data));
    },
    delete_record: () => {
      const { id } = input<{ id: string }>();
      output(host.database.delete(table, id));
    },
    search_records: () => {
      const { query, limit } = input<{ query: string; limit: number }>();
      const term = query.trim().toLowerCase();
      const results = records(100, ['id', label]).filter((row) =>
        String(row[label] ?? '')
          .toLowerCase()
          .includes(term),
      );
      output(
        results.slice(0, Math.min(limit, 10)).map((row) => ({
          id: String(row.id),
          title: String(row[label]).slice(0, 200) || title,
          pageId,
          payload: { id: row.id },
        })),
      );
    },
    widget: (name: string) => {
      const items = records(5, [label]).map((row) => ({
        type: 'Text',
        props: { text: String(row[label] || title).slice(0, 200) },
      }));
      output({
        type: 'Card',
        props: { title: name },
        children: items.length
          ? items
          : [{ type: 'Text', props: { text: '暂无记录', muted: true } }],
      });
    },
  };
}
