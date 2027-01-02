import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PluginUIProvider } from '@islune/plugin-sdk/ui';
import '@islune/plugin-sdk/ui/styles.css';
import Fragments from '../../../plugins/official/fragments/src/desktop/Fragments';
import './fragments-data';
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
