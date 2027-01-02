import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PluginUIProvider, Toast } from '@islune/plugin-sdk/ui';
import '@islune/plugin-sdk/ui/styles.css';
import NotesWorkspace from '../../../plugins/official/notes/src/desktop/NotesWorkspace';
import { useAppStore } from '../../../packages/official-plugin-tools/src/desktop/stores/app';
import { trashFlow, noteOptions } from './notes-editor-data';
function FixtureToasts() {
  const { toasts, dismissToast } = useAppStore();
  return toasts.map((entry) => (
    <Toast
      key={entry.id}
      kind={entry.kind}
      duration={entry.duration}
      action={entry.action}
      onClose={() => dismissToast(entry.id)}
    >
      {entry.message}
    </Toast>
  ));
}
const client = new QueryClient({
  defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});
client.setQueryData(['plugin-settings-options', 'official.notes'], noteOptions);
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/notes?id=sample']}>
      <PluginUIProvider>
        <main className="content" style={{ height: '100vh', boxSizing: 'border-box' }}>
          <NotesWorkspace />
          {trashFlow && <FixtureToasts />}
        </main>
      </PluginUIProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
