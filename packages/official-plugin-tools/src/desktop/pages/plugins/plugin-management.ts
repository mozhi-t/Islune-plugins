import { useQuery } from '@tanstack/react-query';
import { call } from '../../services/core';

export function usePluginOptions(id: string) {
  const query = useQuery({
    queryKey: ['plugin-settings-options', id],
    queryFn: () => call<Record<string, string | number | boolean>>('plugin_settings_get', { id }),
  });
  return query.data ?? {};
}
