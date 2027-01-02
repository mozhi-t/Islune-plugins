import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PluginUIProvider, Toast } from '@islune/plugin-sdk/ui';
import '@islune/plugin-sdk/ui/styles.css';
import { Widget } from '../../../plugins/official/task-list/src/widgets';
import TaskList from '../../../plugins/official/task-list/src/desktop/TaskList';
import { useAppStore } from '../../../packages/official-plugin-tools/src/desktop/stores/app';
import './task-list-data';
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
