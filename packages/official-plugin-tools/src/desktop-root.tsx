import { useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DialogHost, Toast, ToastProvider, ToastViewport } from '@islune/ui';
import { useAppStore } from './desktop/stores/app';
import { flushAll } from './desktop/services/autosave';
import {
  OfficialWidget,
  OfficialWidgetSettings,
  type OfficialWidgetInstance,
} from './desktop/pages/dashboard/OfficialWidget';
import {
  PluginSettingsPanel,
  type PluginSettingsSheetProps,
} from './desktop/pages/plugins/PluginSettingsPanel';
import '@workspace/plugin-sdk/ui/styles.css';
import './embedded.css';

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const params = new URLSearchParams(window.location.search);
const initial = params.get('route') || '/';
const widget = params.has('widget')
  ? (JSON.parse(params.get('widget')!) as OfficialWidgetInstance)
  : undefined;
const pluginSettings = params.has('settings')
  ? (JSON.parse(params.get('settings')!) as Omit<PluginSettingsSheetProps, 'open' | 'onClose'>)
  : undefined;
const configureWidget = params.get('configureWidget') === 'true';
let lastRoute = initial;

function PluginSurface({
  Page,
  Settings,
}: {
  Page: ComponentType;
  Settings: ComponentType<PluginSettingsSheetProps>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const toasts = useAppStore((state) => state.toasts);
  const dismiss = useAppStore((state) => state.dismissToast);
  const setTheme = useAppStore((state) => state.setTheme);
  const [widgetDraft, setWidgetDraft] = useState(widget);
  useEffect(() => {
    function accept(event: MessageEvent) {
      if (event.source !== window.parent) return;
      const input = event.data;
      if (
        input?.type === 'islune-plugin-navigate' &&
        typeof input.route === 'string' &&
        input.route !== lastRoute
      ) {
        lastRoute = input.route;
        void navigate(lastRoute, { replace: true });
      }
      if (input?.type === 'islune-plugin-refresh') void client.invalidateQueries();
      if (input?.type === 'islune-plugin-flush') {
        void flushAll()
          .then(() => {
            window.parent.postMessage({ type: 'islune-plugin-flushed', id: input.id }, '*');
          })
          .catch(() => {
            window.parent.postMessage(
              { type: 'islune-plugin-flushed', id: input.id, failed: true },
              '*',
            );
          });
      }
      if (
        input?.type === 'islune-plugin-theme' &&
        (input.theme === 'light' || input.theme === 'dark')
      ) {
        document.documentElement.dataset.theme = input.theme;
        setTheme(input.theme);
      }
    }
    window.addEventListener('message', accept);
    window.parent.postMessage({ type: 'islune-plugin-ready' }, '*');
    return () => window.removeEventListener('message', accept);
  }, [navigate, setTheme]);

  useEffect(() => {
    const route = location.pathname + location.search + location.hash;
    if (route !== lastRoute) {
      lastRoute = route;
      window.parent.postMessage(
        { type: 'islune-plugin-route', route, replace: location.key === 'default' },
        '*',
      );
    }
  }, [location]);
  return (
    <>
      {pluginSettings ? (
        <Settings
          {...pluginSettings}
          open
          onClose={() => {
            window.parent.postMessage({ type: 'islune-plugin-settings-close' }, '*');
          }}
        />
      ) : widgetDraft && configureWidget ? (
        <OfficialWidgetSettings
          widget={widgetDraft}
          onChange={(settings) => {
            setWidgetDraft({ ...widgetDraft, settings });
            window.parent.postMessage({ type: 'islune-plugin-widget-settings', settings }, '*');
          }}
        />
      ) : widgetDraft ? (
        <div className="widget-body">
          <OfficialWidget widget={widgetDraft} />
        </div>
      ) : (
        <div className="content official-page-content">
          <Page />
        </div>
      )}
      <DialogHost />
      <ToastViewport aria-live="polite">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            kind={toast.kind}
            duration={toast.duration}
            action={toast.action}
            onClose={() => dismiss(toast.id)}
          >
            {toast.message}
          </Toast>
        ))}
      </ToastViewport>
    </>
  );
}

export function renderDesktopPlugin(
  Page: ComponentType,
  Settings: ComponentType<PluginSettingsSheetProps> = PluginSettingsPanel,
) {
  const hostFonts = Array.from(document.fonts).filter((font) =>
    ['HarmonyOS Sans', 'HarmonyOS Sans SC'].includes(font.family.replace(/["']/g, '')),
  );
  // An embedded page may be preloaded while hidden, so request the fonts before mounting.
  void Promise.allSettled(hostFonts.map((font) => font.load())).then(() => {
    createRoot(document.getElementById('root')!).render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initial]}>
          <PluginSurface Page={Page} Settings={Settings} />
        </MemoryRouter>
        <ToastProvider />
      </QueryClientProvider>,
    );
  });
}
