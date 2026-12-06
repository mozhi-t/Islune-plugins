import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PluginUIProvider } from '@workspace/plugin-sdk/ui';
import '@workspace/plugin-sdk/ui/styles.css';
import Subscriptions from '../../../plugins/official/subscriptions/src/desktop/Subscriptions';

Object.assign(window, {
  __TAURI_INTERNALS__: {
    async invoke(command: string) {
      if (command === 'database_request') return [];
      if (command === 'plugin_settings_get') return {};
      throw new Error(`Unsupported fixture command: ${command}`);
    },
  },
});

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <MemoryRouter>
      <PluginUIProvider>
        <main className="content" style={{ height: '100vh', boxSizing: 'border-box' }}>
          <Subscriptions />
        </main>
      </PluginUIProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);
