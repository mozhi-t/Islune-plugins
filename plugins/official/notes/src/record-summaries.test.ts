import { expect, it, vi } from 'vitest';
import { createRecordPlugin } from '@islune/official-plugin-tools/records';

const { select, output } = vi.hoisted(() => ({
  select: vi.fn(({ fields }: { fields: string[] }) => {
    const note = { id: 'large-note', title: 'Large note', body: 'x'.repeat(300_000) };
    const row = Object.fromEntries(Object.entries(note).filter(([key]) => fields?.includes(key)));
    if (!fields || JSON.stringify(row).length > 256 * 1024) throw new Error('RESPONSE_TOO_LARGE');
    return [row];
  }),
  output: vi.fn(),
}));

vi.mock('@islune/plugin-sdk', () => ({
  createPluginContext: () => ({ database: { select } }),
  input: () => ({ query: 'large', limit: 10 }),
  output,
}));

it('reads only the label and search identifier for notes larger than the WASM response limit', () => {
  const notes = createRecordPlugin({
    table: 'documents',
    label: 'title',
    pageId: 'notes',
    title: 'Notes',
  });
  notes.widget('Recent');
  expect(select).toHaveBeenCalledWith({ table: 'documents', fields: ['title'], limit: 5 });
  expect(output.mock.calls[0][0].children[0].props.text).toBe('Large note');
  notes.search_records();
  expect(select).toHaveBeenCalledWith({ table: 'documents', fields: ['id', 'title'], limit: 100 });
  expect(output.mock.calls[1][0][0]).toMatchObject({ id: 'large-note', title: 'Large note' });
});
