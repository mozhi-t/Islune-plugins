import { differenceInCalendarDays, endOfMonth, parseISO } from 'date-fns';
import {
  billingDates,
  cycleAt,
  isoDay,
  monthlyCost,
  nextRenewal,
  validDay,
  type Service,
} from './calculations';
import {
  number,
  text,
  type Row,
} from '../../../../packages/official-plugin-tools/src/desktop/services/core';

export const pluginId = 'official.subscriptions';
export const cycles = { month: '月', year: '年', week: '周', day: '天' };
export const currencies = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KWD'];
export const soonDays = 7;
export const categoryColors = ['#497cef', '#f16a76', '#28b988', '#f9ae4b', '#9462e1', '#2eb1c4'];
export const filters = {
  all: '全部订阅',
  active: '有效订阅',
  soon: '即将到期',
  trial: '试用中',
  expired: '已到期',
  paused: '已暂停',
  cancelled: '已取消',
};

export interface Subscription extends Service {
  name: string;
  category: string;
  status: string;
  auto_renew: number;
  billing_interval: number;
  billing_cycle: keyof typeof cycles;
  active: boolean;
  trial: boolean;
  expired: boolean;
  due: string;
  days: number | null;
  progress: number;
  row: Row;
}

export function subscription(row: Row, today: string): Subscription {
  const currency = text(row, 'currency').toUpperCase();
  const cycle = text(row, 'billing_cycle');
  const start = text(row, 'start_date');
  const next = text(row, 'next_billing_date');
  const status = text(row, 'status') || 'active';
  const trialEnd = text(row, 'trial_end_date') || (status === 'trial' ? next : '');
  const autoRenew = number(row, 'auto_renew', 0) ? 1 : 0;
  const service = {
    id: row.id,
    price_minor: number(row, 'price_minor'),
    currency: /^[A-Z]{3}$/.test(currency) ? currency : 'CNY',
    billing_cycle: Object.hasOwn(cycles, cycle)
      ? (cycle as keyof typeof cycles)
      : ('month' as const),
    billing_interval: Math.max(1, Math.trunc(number(row, 'billing_interval')) || 1),
    status,
    auto_renew: autoRenew,
    start_date: validDay(start) ? start : '',
    next_billing_date: validDay(next) ? next : '',
    trial_end_date: validDay(trialEnd) ? trialEnd : '',
  };

  const { enabled, trial, due } = nextRenewal(service, today);
  const days = due && enabled ? differenceInCalendarDays(parseISO(due), parseISO(today)) : null;
  const expired = days !== null && days < 0;
  const active = enabled && !expired;
  let progress = 0;
  if (active && due && days !== null) {
    const previous = cycleAt(service, due, due)(-1);
    const begin = start > previous && service.start_date && start < due ? start : previous;
    const length = differenceInCalendarDays(parseISO(due), parseISO(begin));
    progress = Math.min(100, Math.max(0, Math.round((1 - days / Math.max(length, 1)) * 100)));
  }
  return {
    ...service,
    row,
    name: text(row, 'name').trim() || '未命名订阅',
    category: text(row, 'category').trim() || '未分类',
    active,
    trial,
    expired,
    due,
    days,
    progress,
  };
}

export function isSoon(item: Subscription, days = soonDays) {
  return item.active && item.days !== null && item.days <= days;
}
export function matchesFilter(item: Subscription, filter: string) {
  switch (filter) {
    case 'all':
      return true;
    case 'active':
      return item.active;
    case 'soon':
      return isSoon(item);
    case 'expired':
      return item.expired;
    case 'trial':
      return item.trial;
    default:
      return item.status === filter;
  }
}
export const compareName = new Intl.Collator('zh-CN').compare;
export function byDue(a: Subscription, b: Subscription) {
  const rank = (s: Subscription) => (s.active && s.due ? 0 : s.expired ? 1 : 2);
  return rank(a) - rank(b) || a.due.localeCompare(b.due) || compareName(a.name, b.name);
}
export function cycleLabel(item: Subscription) {
  if (item.billing_cycle === 'month' && item.billing_interval === 3) return '季';
  const unit = cycles[item.billing_cycle];
  return item.billing_interval > 1 ? `${item.billing_interval} ${unit}` : unit;
}
export function shortDate(date: string, today: string) {
  if (!date) return '日期待设置';
  const [year, month, day] = date.split('-');
  return `${today.slice(0, 4) === year ? '' : year + '年'}${Number(month)}月${Number(day)}日`;
}
export function daysLabel(days: number | null) {
  if (days === null) return '';
  if (days < 0) return '已到期';
  if (days === 0) return '今天';
  if (days === 1) return '明天';
  return `还剩 ${days} 天`;
}
export function eventLabel(item: Subscription) {
  if (item.trial) return '试用结束';
  return item.auto_renew ? '续费' : '到期';
}
export function nextPeriod(item: Subscription, today: string) {
  const anchor = item.due && item.due > today ? item.due : today;
  return cycleAt(item, anchor, anchor)(1);
}

export interface SubscriptionEvent {
  item: Subscription;
  date: string;
  label: string;
  charge: boolean;
}

// Keep only the most recent date range per immutable row. A refresh after adding
// one subscription can reuse all other projections, including daily plans.
const schedules = new WeakMap<Subscription, { range: string; dates: string[] }>();
export function eventsBetween(items: Subscription[], from: string, until: string, today: string) {
  const range = from + ':' + until + ':' + today;
  const events: SubscriptionEvent[] = [];
  for (const item of items) {
    if (!item.active || !item.due) continue;
    const cached = schedules.get(item);
    const dates = cached?.range === range ? cached.dates : billingDates(item, from, until, today);
    if (dates !== cached?.dates) schedules.set(item, { range, dates });
    for (const date of dates) {
      const label = item.trial_end_date === date ? '试用结束' : item.auto_renew ? '续费' : '到期';
      const charge = !!item.auto_renew;
      events.push({ item, date, label, charge });
    }
    if (item.trial && item.due >= from && item.due <= until && !dates.includes(item.due)) {
      events.push({ item, date: item.due, label: '试用结束', charge: false });
    }
  }
  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || compareName(a.item.name, b.item.name),
  );
}

export function monthSummary(items: Subscription[], month: string, today: string) {
  const start = month + '-01';
  const end = isoDay(endOfMonth(parseISO(start)));
  const events = eventsBetween(items, start, end, today);
  const totals = new Map<string, number>();
  for (const { item, charge } of events) {
    if (!charge) continue;
    const total = (totals.get(item.currency) ?? 0) + item.price_minor;
    if (!Number.isSafeInteger(total)) throw new Error('累计金额超出安全范围');
    totals.set(item.currency, total);
  }
  return { events, totals };
}

/** Distribute the rounding remainder so visible category percentages add up to 100. */
export function percentages(amounts: number[]) {
  const total = amounts.reduce((sum, value) => sum + value, 0);
  if (!total) return amounts.map(() => 0);
  const shares = amounts.map((value) => (value / total) * 100);
  const result = shares.map(Math.floor);
  const remaining = 100 - result.reduce((sum, value) => sum + value, 0);
  const order = shares
    .map((value, i) => ({ i, fraction: value - result[i] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { i } of order.slice(0, remaining)) result[i]++;
  return result;
}

export function categoriesFor(items: Subscription[], currency: string) {
  const groups = new Map<string, Subscription[]>();
  for (const item of items) {
    if (!item.active || item.currency !== currency) continue;
    const category = item.category;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category)!.push(item);
  }
  return [...groups]
    .map(([name, group]) => ({
      name,
      count: group.length,
      amount: monthlyCost(group)[currency] ?? 0,
    }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count);
}
