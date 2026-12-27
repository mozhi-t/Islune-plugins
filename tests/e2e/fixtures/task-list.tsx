import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PluginUIProvider, Toast } from '@islune/plugin-sdk/ui';
import '@islune/plugin-sdk/ui/styles.css';
import { Widget } from '../../../plugins/official/task-list/src/widgets';
import TaskList from '../../../plugins/official/task-list/src/desktop/TaskList';
import { useAppStore } from '../../../packages/official-plugin-tools/src/desktop/stores/app';
import type { Row } from '../../../packages/official-plugin-tools/src/desktop/services/core';
import { dayInZone, shiftDay } from '../../../plugins/official/task-list/src/desktop/task-model';

const today = dayInZone('Asia/Shanghai');
const base = {
  event_id: null,
  completed: 0,
  notify_enabled: 0,
  deleted_at: null,
  due_time: null,
  timezone: 'Asia/Shanghai',
  version: 1,
  created_at: new Date().toISOString(),
};
const tasks: Row[] = [
  {
    ...base,
    id: 'past',
    title: '整理上周的项目资料',
    priority: 1,
    due_date: shiftDay(today, -1),
    project_id: 'work',
    tags: ['项目'],
  },
  {
    ...base,
    id: 'today',
    title: '完成任务清单的交互设计',
    priority: 2,
    due_date: today,
    project_id: 'work',
    tags: ['设计', '本周'],
  },
  {
    ...base,
    id: 'tomorrow',
    title: '准备明天的读书笔记',
    priority: 3,
    due_date: shiftDay(today, 1),
    project_id: 'personal',
    tags: [],
  },
  {
    ...base,
    id: 'none',
    title: '找一个周末，去看看新的展览',
    priority: 0,
    due_date: null,
    project_id: 'personal',
    tags: [],
  },
];
const categories: Row[] = [
  { id: 'work', name: '工作任务', color: '#086ad8' },
  { id: 'personal', name: '个人备忘', color: '#a56300' },
];
const series: Row[] = [],
  subtasks: Row[] = [];
Object.assign(window, {
  isTauri: true,
  taskFixture: { tasks, categories, series },
  __TAURI_INTERNALS__: {
    invoke: async (command: string, args: Record<string, any>) => {
      if (command === 'setting_get') return JSON.parse(localStorage.getItem(args.key) ?? 'null');
      if (command === 'setting_set') {
        localStorage.setItem(args.key, JSON.stringify(args.value));
        return null;
      }
      const op = args.operation === 'procedure' ? args.payload.name : args.operation;
      const p = args.operation === 'procedure' ? args.payload.payload : args.payload;
      if (command === 'database_request' && args.operation === 'procedure') {
        if (op === 'list')
          return structuredClone({
            tasks,
            categories,
            series,
            subtasks,
            trashRetentionDays: 30,
          });
        if (op === 'stopSeries') {
          series.find((s) => s.id === p.id)!.enabled = 0;
          return { stopped: true };
        }
        let row = tasks.find((r) => r.id === p.id);
        if (p.expectedVersion && row?.version !== p.expectedVersion)
          throw { message: '任务已在其他位置修改', code: 'VERSION_CONFLICT' };
        if (op === 'save') {
          const fixture = (window as any).taskFixture;
          if (fixture.nextSaveError) {
            const error = fixture.nextSaveError;
            delete fixture.nextSaveError;
            throw error;
          }
          fixture.lastSave = structuredClone(p);
          if (!row) {
            row = { ...base, id: crypto.randomUUID() };
            tasks.push(row);
          }
          Object.assign(row, p.values, { version: Number(row.version) + 1 });
          if (row.due_date) row.due_at = `${row.due_date}T${row.due_time || '23:59'}:00+08:00`;
        } else if (op === 'deleteCategory') {
          categories.splice(
            categories.findIndex((c) => c.id === p.id),
            1,
          );
          tasks.forEach((r) => {
            if (r.project_id === p.id) r.project_id = null;
          });
          return {};
        } else throw new Error(op);
        return structuredClone(row);
      }
      if (command === 'database_request') {
        if (p.table === 'tasks') {
          const row = tasks.find((r) => r.id === p.where?.id);
          if (op === 'select') return row ? [structuredClone(row)] : [];
          if (p.expectedVersion && p.expectedVersion !== row?.version)
            throw { message: '任务已在其他位置修改', code: 'VERSION_CONFLICT' };
          const fixture = (window as any).taskFixture;
          if (fixture.nextSaveError) {
            const error = fixture.nextSaveError;
            delete fixture.nextSaveError;
            throw error;
          }
          if (op === 'insert' || op === 'update') fixture.lastSave = structuredClone(p);
          const task: Row = row ?? {
            ...base,
            id: crypto.randomUUID(),
            version: 0,
          };
          if (!row) tasks.push(task);
          Object.assign(task, p.values, { version: Number(task.version) + 1 });
          if (op === 'delete') task.deleted_at = new Date().toISOString();
          if (op === 'restore') task.deleted_at = null;
          return structuredClone(task);
        }
        const rows = p.table === 'categories' ? categories : subtasks;
        if (op === 'insert') {
          const row = { id: crypto.randomUUID(), ...p.values };
          rows.push(row);
          return row;
        }
        const row = rows.find((r) => r.id === p.where.id)!;
        if (op === 'update') Object.assign(row, p.values);
        else rows.splice(rows.indexOf(row), 1);
        return row;
      }
      throw new Error(command);
    },
  },
});
function Fixture() {
  const store = useAppStore();
  const widgetId = new URLSearchParams(location.search).get('widget');
  if (widgetId)
    return (
      <div className="widget-body" data-view={widgetId}>
        <Widget widget={{ widgetId, pluginId: 'official.task-list', settings: {} }} />
      </div>
    );
  return (
    <>
      <main className="content" style={{ height: '100vh', boxSizing: 'border-box' }}>
        <TaskList />
      </main>
      {store.toasts.map((t) => (
        <Toast
          key={t.id}
          kind={t.kind}
          duration={t.duration}
          action={t.action}
          onClose={() => store.dismissToast(t.id)}
        >
          {t.message}
        </Toast>
      ))}
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>
      <PluginUIProvider>
        <Fixture />
      </PluginUIProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
