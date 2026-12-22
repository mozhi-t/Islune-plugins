import { useQuery } from '@tanstack/react-query';
import { surface } from '../../services/core';
import type { PluginInfo } from '../../services/core';
import type { PluginManifest, PluginSettings } from '@islune/plugin-protocol';

export interface InstalledPlugin extends PluginInfo {
  settingsOptions?: PluginManifest['settingsOptions'];
  settings?: PluginSettings;
}

export const pluginOptionsKey = (id: string) => ['plugin-settings-options', id];

export function usePluginOptions(id: string) {
  const query = useQuery({
    queryKey: pluginOptionsKey(id),
    queryFn: () => surface.settings.get<Record<string, string | number | boolean>>(),
  });
  return query.data ?? {};
}
