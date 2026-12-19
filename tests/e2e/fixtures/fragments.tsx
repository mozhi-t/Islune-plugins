import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { PluginUIProvider } from '@workspace/plugin-sdk/ui';
import '@workspace/plugin-sdk/ui/styles.css';
import Fragments from '../../../plugins/official/fragments/src/desktop/Fragments';
import {
  normalizeFragment,
  fragmentTags,
  fragmentText,
  type FragmentDocument,
} from '../../../plugins/official/fragments/src/desktop/fragment-model';
import { useAppStore } from '../../../packages/official-plugin-tools/src/desktop/stores/app';
import type { Row } from '../../../packages/official-plugin-tools/src/desktop/services/core';
const rows: Row[] = [
  {
    id: 'first',
    content: '把一闪而过的想法记下来。 #学习/前端\n下次再读，也许会有新的连接。',
    created_at: '2026-11-04T01:30:00Z',
    updated_at: '2026-11-04T01:30:00Z',
    version: 1,
    attachment_ids: [],
  },
  {
    id: 'second',
    content: '给自己留一点慢慢思考的时间。 #生活',
    created_at: '2026-11-03T12:45:00Z',
    updated_at: '2026-11-03T12:45:00Z',
    version: 1,
    attachment_ids: [],
  },
];
const notifications: string[] = [];
useAppStore.setState({
  notify: (message) => {
    notifications.push(message);
  },
});
const normalize = (row: Row) => {
  const document =
    (row.document as FragmentDocument | undefined) ??
    normalizeFragment({
      type: 'doc',
      content: String(row.content ?? '')
        .split('\n')
        .map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
    });
  row.document = document;
  row.content = fragmentText(document.doc);
  row.tags = fragmentTags(document.doc);
  return row;
};
rows.forEach(normalize);
Object.assign(window, {
  isTauri: true,
  fragmentFixture: { rows, notifications },
  __TAURI_INTERNALS__: {
    invoke: async (command: string, args: Record<string, any>) => {
      if (command === 'setting_get') return JSON.parse(localStorage.getItem(args.key) ?? 'null');
      if (command === 'setting_set') {
        localStorage.setItem(args.key, JSON.stringify(args.value));
        return null;
      }
      if (command === 'database_request') {
        const { operation, payload } = args;
        if (operation === 'select') {
          const filtered = rows.filter((row) =>
            Boolean(row.deleted_at) === Boolean(payload.deletedOnly) &&
            (!payload.where || row.id === payload.where.id) &&
            (!payload.ids || payload.ids.includes(row.id)));
          const field = payload.orderBy ?? 'created_at';
          filtered.sort((a,b) => (String(a[field]).localeCompare(String(b[field])) || a.id.localeCompare(b.id)) * (payload.descending ? -1 : 1));
          const start = payload.after ? filtered.findIndex(row => row.id === payload.after.id) + 1 : 0;
          return structuredClone(filtered.slice(start, start + (payload.limit ?? 200)).map(row =>
            payload.fields ? Object.fromEntries(payload.fields.map((key: string) => [key,row[key]])) : row));
        }
        if (operation === 'insert') {
          const row = normalize({
            ...payload.values,
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            version: 1,
          });
          rows.push(row);
          return structuredClone(row);
        }
        const row = rows.find((r) => r.id === payload.where.id)!;
        if (operation === 'update') {
          if (payload.expectedVersion !== row.version)
            throw { message: '笔记已在另一处更新', code: 'VERSION_CONFLICT' };
          Object.assign(row, payload.values, { version: Number(row.version) + 1 });
          normalize(row);
        }
        if (operation === 'delete') row.deleted_at = new Date().toISOString();
        if (operation === 'restore') row.deleted_at = null;
        if (operation === 'purge') rows.splice(rows.indexOf(row), 1);
        return structuredClone(row);
      }
      if (command === 'external_open') return null;
      throw new Error(`Unsupported fixture command: ${command}`);
    },
  },
});
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider
    client={
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      })
    }
  >
    <MemoryRouter>
      <PluginUIProvider>
        <main className="content" style={{ height: '100vh', boxSizing: 'border-box' }}>
          <Fragments />
        </main>
      </PluginUIProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
