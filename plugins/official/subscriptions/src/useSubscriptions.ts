import { useEffect, useMemo, useState } from 'react';
import { startOfTomorrow } from 'date-fns';
import { useRecords } from '../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import { isoDay } from './calculations';
import { byDue, pluginId, subscription, type Subscription } from './subscriptions';

function useToday() {
  const [today, setToday] = useState(() => isoDay(new Date()));
  useEffect(() => {
    // Pages and widgets can stay mounted while the app is in the tray overnight.
    let timeout: number;
    function refresh() {
      clearTimeout(timeout);
      setToday(isoDay(new Date()));
      timeout = window.setTimeout(refresh, startOfTomorrow().getTime() - Date.now() + 100);
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}

export function useSubscriptions() {
  // Append new rows at the end of the query cache. Display order is computed by byDue.
  const records = useRecords(pluginId, 'services', { orderBy: 'created_at' });
  const today = useToday();
  // React Query preserves unchanged rows. Reuse their parsed dates and card props
  // on refetch so a single save doesn't re-render every card behind the sheet.
  const project = useMemo(() => {
    const cache = new WeakMap<Subscription['row'], Subscription>();
    return (row: Subscription['row']) => {
      let item = cache.get(row);
      if (!item) {
        item = subscription(row, today);
        cache.set(row, item);
      }
      return item;
    };
  }, [today]);
  const items = useMemo(
    () => (records.data ?? []).map(project).sort(byDue),
    [records.data, project],
  );
  return { records, today, items };
}
