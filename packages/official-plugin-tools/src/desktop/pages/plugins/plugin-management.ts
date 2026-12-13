import { useQuery } from '@tanstack/react-query';
import { call } from '../../services/core';
import type { PluginInfo } from '../../services/core';
import type { PluginManifest, PluginSettings } from '@workspace/plugin-protocol';

export interface InstalledPlugin extends PluginInfo {
  settingsOptions?: PluginManifest['settingsOptions'];
  settings?: PluginSettings;
}

export const pluginOptionsKey = (id: string) => ['plugin-settings-options', id];

export function usePluginOptions(id: string) {
  const query = useQuery({
    queryKey: pluginOptionsKey(id),
    queryFn: () => call<Record<string, string | number | boolean>>('plugin_settings_get', { id }),
  });
  return query.data ?? {};
}
