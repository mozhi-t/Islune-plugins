import { useMemo, useState } from 'react';
import type { Settlement } from '../useSettlement';
import { monthSummary, type Subscription, type SubscriptionEvent } from '../subscriptions';

export function useRenewals(items: Subscription[], today: string, settlement: Settlement) {
  const { exchange } = settlement;
  const [focus, setFocus] = useState(today);
  const [selected, setSelected] = useState('');
  const month = focus.slice(0, 7);
  const summary = useMemo(() => {
    try {
      const { events, totals } = monthSummary(items, month, today, exchange);
      const days = new Map<string, SubscriptionEvent[]>();
      for (const event of events) {
        if (!days.has(event.date)) days.set(event.date, []);
        days.get(event.date)!.push(event);
      }
      return { events, totals, days };
    } catch (error) {
      return error as Error;
    }
  }, [items, month, today, exchange]);
  return { focus, setFocus, selected, setSelected, month, summary };
}
