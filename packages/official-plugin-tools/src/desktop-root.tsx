import { useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { embedded } from '@islune/plugin-sdk';
import { DialogHost } from '@islune/ui';
import { useAppStore } from './desktop/stores/app';
import { flushAll } from './desktop/services/autosave';
import type {
  WidgetProps,
  WidgetSettingsProps,
  WidgetInstance,
} from './desktop/pages/dashboard/widget';
type Widgets = {
  Widget: ComponentType<WidgetProps>;
  WidgetSettings: ComponentType<WidgetSettingsProps>;
};
import {
  PluginSettingsPanel,
  type PluginSettingsSheetProps,
} from './desktop/pages/plugins/PluginSettingsPanel';
import '@islune/plugin-sdk/ui/styles.css';
import './embedded.css';

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const params = new URLSearchParams(window.location.search);
const initial = params.get('route') || '/';
const widget = params.has('widget')
  ? (JSON.parse(params.get('widget')!) as WidgetInstance)
  : undefined;
const pluginSettings = params.has('settings')
  ? (JSON.parse(params.get('settings')!) as Omit<PluginSettingsSheetProps, 'open' | 'onClose'>)
  : undefined;
const configureWidget = params.get('configureWidget') === 'true';
let lastRoute = initial;

function PluginSurface({
  Page,
  Widget,
  WidgetSettings,
  Settings,
}: {
  Page: ComponentType;
  Settings: ComponentType<PluginSettingsSheetProps>;
} & Widgets) {
  const location = useLocation();
  const navigate = useNavigate();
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
      if (input?.type === 'islune-notification-action')
        useAppStore
          .getState()
          .toasts.find((n) => n.id === input.id)
          ?.action?.onPress();
      if (input?.type === 'islune-notification-close')
        useAppStore.getState().dismissToast(input.id);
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
    function widgetMenu(event: MouseEvent) {
      if (!widget || configureWidget) return;
      event.preventDefault();
      window.parent.postMessage(
        { type: 'islune-widget-menu', x: event.clientX, y: event.clientY },
        '*',
      );
    }
    window.addEventListener('contextmenu', widgetMenu, true);
    window.addEventListener('message', accept);
    embedded.ready();
    return () => {
      window.removeEventListener('contextmenu', widgetMenu, true);
      window.removeEventListener('message', accept);
    };
  }, [navigate, setTheme]);

  useEffect(() => {
    const route = location.pathname + location.search + location.hash;
    if (route !== lastRoute) {
      lastRoute = route;
      window.parent.postMessage(
        {
          type: 'islune-plugin-route',
          route,
          replace: location.key === 'default',
        },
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
        <WidgetSettings
          widget={widgetDraft}
          onChange={(settings) => {
            setWidgetDraft({ ...widgetDraft, settings });
            embedded.updateWidget(settings);
          }}
        />
      ) : widgetDraft ? (
        <div className="widget-body" data-view={widgetDraft.widgetId}>
          <Widget widget={widgetDraft} />
        </div>
      ) : (
        <div className="content official-page-content">
          <Page />
        </div>
      )}
      <DialogHost />
    </>
  );
}

export function renderDesktopPlugin(
  Page: ComponentType,
  widgets: Widgets,
  Settings: ComponentType<PluginSettingsSheetProps> = PluginSettingsPanel,
) {
  const hostFonts = Array.from(document.fonts).filter((font) =>
    ['HarmonyOS Sans', 'HarmonyOS Sans SC'].includes(font.family.replace(/["']/g, '')),
  );
  // Page layout depends on font metrics. Small widgets use only the faces in their CSS.
  function mount() {
    createRoot(document.getElementById('root')!).render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initial]}>
          <PluginSurface {...widgets} Page={Page} Settings={Settings} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }
  if (widget) mount();
  else void Promise.allSettled(hostFonts.map((font) => font.load())).then(mount);
}
