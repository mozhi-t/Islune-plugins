import { useMemo } from 'react';
import { monthlyCost } from '../calculations';
import type { Settlement } from '../useSettlement';
import { isSoon, monthSummary, type Subscription } from '../subscriptions';

export function useCostSummary(items: Subscription[], today: string, settlement: Settlement) {
  const { exchange } = settlement;
  const active = useMemo(() => items.filter((item) => item.active), [items]);
  const soon = useMemo(() => items.filter((item) => isSoon(item)), [items]);
  const summary = useMemo(() => {
    try {
      return {
        cost: monthlyCost(active, exchange),
        ...monthSummary(active, today.slice(0, 7), today, exchange),
      };
    } catch (err) {
      return err as Error;
    }
  }, [active, today, exchange]);
  return { active, soon, summary };
}
