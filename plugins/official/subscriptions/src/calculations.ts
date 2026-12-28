import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfMonth,
  format,
  isValid,
  parseISO,
} from 'date-fns';

export interface Service {
  id: string;
  price_minor: number;
  currency: string;
  billing_cycle: string;
  billing_interval?: number;
  start_date: string;
  next_billing_date: string;
  status?: string;
  auto_renew?: number;
  trial_end_date?: string;
}
export interface Payment {
  amount_minor: number;
  currency: string;
  paid_at: string;
}
const formats = new Map<string, Intl.NumberFormat>();
function moneyFormat(currency: string) {
  let formatter = formats.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('zh-CN', { style: 'currency', currency });
    formats.set(currency, formatter);
  }
  return formatter;
}
export function currencyDigits(currency: string) {
  return moneyFormat(currency).resolvedOptions().maximumFractionDigits ?? 2;
}
export function parseMinor(value: string, currency: string): number {
  const digits = currencyDigits(currency);
  const clean = value.trim();
  if (!new RegExp(`^\\d+(?:\\.\\d{0,${digits}})?$`).test(clean))
    throw new Error(`请输入非负金额，${currency} 最多支持 ${digits} 位小数`);
  const [integer, fraction = ''] = clean.split('.');
  const result =
    BigInt(integer) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0') || '0');
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('金额超出安全范围');
  return Number(result);
}
export function formatMinor(minor: number, currency: string) {
  return moneyFormat(currency).format(minor / 10 ** currencyDigits(currency));
}
type Fraction = readonly [bigint, bigint];
export type RateTable = Record<string, { date: string; rate: number }>;
export interface Exchange {
  currency: string;
  date: string;
  factors: ReadonlyMap<string, Fraction>;
}

// Express the quote as minor units per USD. Retain the published decimal
// precision even when crossing currencies with 0, 2 or 3 fraction digits.
function minorRate(rate: number, code: string): Fraction {
  const [mantissa, exponent = '0'] = String(rate).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const power = currencyDigits(code) + Number(exponent) - fraction.length;
  return [
    BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, power)),
    10n ** BigInt(Math.max(0, -power)),
  ];
}

export function exchangeFor(
  sources: string[],
  currency: string,
  table: RateTable,
): Exchange | undefined {
  const rates = new Map<string, Fraction>();
  let date = '';
  for (const code of new Set([...sources, currency])) {
    if (code === 'USD') {
      rates.set(code, minorRate(1, code));
      continue;
    }
    const quote = table[code];
    if (!quote || !Number.isFinite(quote.rate) || quote.rate <= 0 || !validDay(quote.date))
      return undefined;
    if (!date || quote.date < date) date = quote.date;
    rates.set(code, minorRate(quote.rate, code));
  }
  const [n, d] = rates.get(currency)!;
  const factors = new Map<string, Fraction>();
  for (const [code, [a, b]] of rates) factors.set(code, [n * b, d * a]);
  return { currency, date, factors };
}

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
// Combine proration and conversion before rounding. Rounding a single charge
// first would lose small amounts, especially for daily plans and JPY.
export function costTotals(services: Service[], period: 'monthly' | 'charge', exchange?: Exchange) {
  const groups = new Map<string, Fraction>();
  for (const s of services) {
    if (s.status && s.status !== 'active' && s.status !== 'trial') continue;
    if (!Number.isSafeInteger(s.price_minor) || s.price_minor < 0)
      throw new Error('订阅金额不是安全整数');
    const factor = exchange?.factors.get(s.currency);
    if (exchange && !factor) throw new Error('缺少 ' + s.currency + ' 参考汇率');
    let numerator = BigInt(s.price_minor) * (factor?.[0] ?? 1n);
    let denominator = factor?.[1] ?? 1n;
    if (period === 'monthly') {
      denominator *= BigInt(Math.max(1, s.billing_interval || 1));
      if (s.billing_cycle === 'year') denominator *= 12n;
      if (s.billing_cycle === 'week') {
        numerator *= 3652425n;
        denominator *= 840000n;
      }
      if (s.billing_cycle === 'day') {
        numerator *= 3652425n;
        denominator *= 120000n;
      }
    }
    const currency = exchange?.currency ?? s.currency;
    const [n, d] = groups.get(currency) ?? [0n, 1n];
    const nextN = n * denominator + numerator * d;
    const nextD = d * denominator;
    const common = gcd(nextN, nextD);
    groups.set(currency, [nextN / common, nextD / common]);
  }
  const totals = new Map<string, number>();
  for (const [currency, [n, d]] of groups) {
    const minor = Number((n * 2n + d) / (d * 2n));
    if (!Number.isSafeInteger(minor)) throw new Error('累计金额超出安全范围');
    totals.set(currency, minor);
  }
  return totals;
}
export function monthlyCost(services: Service[], exchange?: Exchange): Record<string, number> {
  return Object.fromEntries(costTotals(services, 'monthly', exchange));
}
export function actualSpend(payments: Payment[], month: string): Record<string, number> {
  const groups: Record<string, number> = {};
  for (const p of payments.filter((p) => p.paid_at.slice(0, 7) === month)) {
    if (!Number.isSafeInteger(p.amount_minor)) throw new Error('付款金额不是安全整数');
    groups[p.currency] = (groups[p.currency] || 0) + p.amount_minor;
    if (!Number.isSafeInteger(groups[p.currency])) throw new Error('累计金额超出安全范围');
  }
  return groups;
}
export const isoDay = (value: Date) => format(value, 'yyyy-MM-dd');
export function validDay(value?: string): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

export type Schedule = Pick<
  Service,
  | 'status'
  | 'auto_renew'
  | 'start_date'
  | 'next_billing_date'
  | 'trial_end_date'
  | 'billing_cycle'
  | 'billing_interval'
>;
// Offset every occurrence from the anchor, so Jan 31 → Feb 28 → Mar 31 doesn't drift.
export function cycleAt(service: Schedule, anchor: string, day: string) {
  const base = parseISO(anchor);
  const target = parseISO(day);
  const interval = Math.max(1, Math.trunc(service.billing_interval || 1));
  const daily = ['day', 'week'].includes(service.billing_cycle);
  const step =
    interval *
    (daily
      ? service.billing_cycle === 'week'
        ? 7
        : 1
      : service.billing_cycle === 'year'
        ? 12
        : 1);
  const distance = daily
    ? differenceInCalendarDays(target, base)
    : differenceInCalendarMonths(target, base);
  const startDay = Number(service.start_date?.slice(-2)) || 1;
  const original =
    base.getDate() === endOfMonth(base).getDate()
      ? Math.max(startDay, base.getDate())
      : base.getDate();
  const at = (index: number) => {
    if (daily) return isoDay(addDays(base, index * step));
    const date = addMonths(base, index * step);
    date.setDate(Math.min(original, endOfMonth(date).getDate()));
    return isoDay(date);
  };
  let index = Math.floor(distance / step);
  if (at(index) < day) index++;
  return (offset = 0) => at(index + offset);
}

/** Use the same date for the cards, widgets and background notification scheduler. */
export function nextRenewal(service: Schedule, today: string) {
  const enabled = !service.status || service.status === 'active' || service.status === 'trial';
  const trialEnd =
    service.trial_end_date || (service.status === 'trial' ? service.next_billing_date : '');
  const trial = enabled && !!trialEnd && trialEnd >= today;
  const anchor = service.next_billing_date || trialEnd || service.start_date;
  const firstBill = [today, service.start_date, trialEnd].sort().at(-1)!;
  // Never roll a missed manual payment forward without confirmation.
  const due = trial
    ? trialEnd
    : enabled && service.auto_renew && anchor && anchor < firstBill
      ? cycleAt(service, anchor, firstBill)()
      : anchor;
  return { enabled, trial, due };
}

/**
 * Historical callers project from the original start. In the live view the user's
 * next date is authoritative. Do not invent an earlier future charge when they
 * have deliberately moved the next one, e.g. after redeeming a free month.
 */
export function billingDates(
  service: Service,
  from: string,
  until: string,
  today?: string,
): string[] {
  if (service.status && !['active', 'trial'].includes(service.status)) return [];
  const next = service.next_billing_date;
  const start = validDay(service.start_date) ? service.start_date : next;
  const anchor = today && validDay(next) ? next : start;
  if (!validDay(anchor) || !validDay(from) || !validDay(until) || from > until) return [];
  const trial = service.trial_end_date;
  const first = [from, start, validDay(trial) ? trial : ''].sort().at(-1)!;
  if (service.auto_renew === 0) return next >= first && next <= until ? [next] : [];
  if (first > until) return [];
  const at = cycleAt(service, anchor, first);
  const dates: string[] = [];
  for (let index = 0; index < 50000; index++) {
    const date = at(index);
    if (date > until || date.length !== 10) break;
    if (!today || date < today || date >= next) dates.push(date);
  }
  return dates;
}
export function expectedSpend(services: Service[], month: string): Record<string, number> {
  const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  const groups: Record<string, number> = {};
  for (const s of services) {
    const count = billingDates(s, `${month}-01`, end).length;
    groups[s.currency] = (groups[s.currency] || 0) + s.price_minor * count;
    if (!Number.isSafeInteger(groups[s.currency])) throw new Error('累计金额超出安全范围');
  }
  return groups;
}
/** Upcoming twelve calendar months; never multiply an already rounded monthly average. */
export function annualForecast(services: Service[], startMonth: string): Record<string, number> {
  const groups: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    const month = new Date(
      Date.UTC(Number(startMonth.slice(0, 4)), Number(startMonth.slice(5, 7)) - 1 + i, 1),
    )
      .toISOString()
      .slice(0, 7);
    for (const [currency, amount] of Object.entries(expectedSpend(services, month))) {
      groups[currency] = (groups[currency] || 0) + amount;
      if (!Number.isSafeInteger(groups[currency])) throw new Error('累计金额超出安全范围');
    }
  }
  return groups;
}
