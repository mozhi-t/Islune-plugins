import { parseISO, subDays } from 'date-fns';
import type { TransactionContext } from '@islune/plugin-sdk';
import { isoDay, nextRenewal, validDay, type Schedule } from './calculations';

type ServiceReminder = Schedule & { id: string; name: string; reminder_days: number };
type Reminder = { due: string; at: string };
type Maintenance = { now: string; timezone: string; notifications: boolean };
type Context = Pick<TransactionContext, 'scan' | 'local' | 'merge' | 'occurrences'>;

const bucket = 'renewal-reminders';

/** Runs in the host scheduler, including when the subscription page is closed. */
export function maintain(tx: Context, { now, timezone, notifications: allowed }: Maintenance) {
  const notifications: {
    resource: string;
    id: string;
    at: string;
    title: string;
    body: string;
    persistent: boolean;
  }[] = [];
  if (!allowed) return { notifications };

  const rows = tx.scan<ServiceReminder>('services', {
    fields: [
      'id',
      'name',
      'status',
      'start_date',
      'next_billing_date',
      'trial_end_date',
      'billing_cycle',
      'billing_interval',
      'auto_renew',
      'reminder_days',
    ],
  });
  if (!rows.length) return { notifications };
  const timestamp = Date.parse(now);
  const earliest = timestamp - 86_400_000;
  const today = tx.occurrences({ start: now, timezone })[0].date;
  const previous = tx.local<Reminder>(bucket);
  const changes: Record<string, Reminder> = {};
  const times = new Map<string, string>();
  for (const row of rows) {
    if (row.status !== 'active' && row.status !== 'trial') continue;
    const next = validDay(row.next_billing_date) ? row.next_billing_date : '';
    const trialEnd = validDay(row.trial_end_date) ? row.trial_end_date : '';
    if (!next && !trialEnd) continue;
    const { due, trial } = nextRenewal(
      {
        ...row,
        start_date: validDay(row.start_date) ? row.start_date : '',
        next_billing_date: next,
        trial_end_date: trialEnd,
      },
      today,
    );
    const lead = row.reminder_days ?? 3;
    if (!Number.isInteger(lead) || lead < 0 || lead > 365 || !validDay(due) || due < today)
      continue;
    const day = isoDay(subDays(parseISO(due), lead));
    if (day > today) continue;

    // The host identifies a delivery by its scheduled timestamp and only accepts
    // the last 24 hours. Keep the first catch-up time stable across restarts.
    const saved = previous[row.id];
    let at = saved?.due === due ? saved.at : undefined;
    if (!at) {
      if (!times.has(day))
        times.set(day, tx.occurrences({ start: day + 'T09:00', timezone })[0].at);
      at = times.get(day)!;
      if (Date.parse(at) < earliest) at = now;
      if (Date.parse(at) <= timestamp) changes[row.id] = { due, at };
    }
    if (Date.parse(at) < earliest) continue;
    const name = (row.name?.trim() || '未命名订阅').slice(0, 160);
    const title = trial ? '订阅试用即将结束' : row.auto_renew ? '订阅即将自动续费' : '订阅即将到期';
    const action = trial ? '结束试用' : row.auto_renew ? '自动续费' : '到期，请记得手动续费';
    notifications.push({
      resource: 'services',
      id: row.id,
      at,
      title,
      body: `${name} 将于 ${due} ${action}。`,
      persistent: true,
    });
  }
  if (Object.keys(changes).length) tx.merge(bucket, changes);
  return { notifications };
}
