import { describe, expect, it } from 'vitest';
import { apps, findApp, searchApps } from './apps';
import { monthlyCost } from './calculations';
import {
  byDue,
  categoriesFor,
  cycleLabel,
  daysLabel,
  eventsBetween,
  isSoon,
  matchesFilter,
  monthSummary,
  nextPeriod,
  percentages,
  subscription,
} from './subscriptions';

const today = '2026-09-03';
const item = (values: Record<string, unknown> = {}, day = today) =>
  subscription(
    {
      id: 'demo',
      name: 'Apple Music',
      category: '音乐',
      price_minor: 1100,
      currency: 'CNY',
      auto_renew: 1,
      start_date: '2026-01-01',
      next_billing_date: '2026-09-05',
      ...values,
    },
    day,
  );

describe('subscription manager', () => {
  it('defaults to manual renewal and honors existing automatic subscriptions', () => {
    const manual = subscription({ id: 'manual', next_billing_date: '2026-09-02' }, today);
    expect(manual.auto_renew).toBe(0);
    expect(manual.expired).toBe(true);
    expect(item({ auto_renew: 1, next_billing_date: '2026-09-02' }).due).toBe('2026-10-02');
  });
  it('uses the next billing date as the live anchor, including quarterly and annual renewals', () => {
    const quarterly = item({ billing_interval: 3, next_billing_date: '2026-10-14' });
    const annual = item({ id: 'year', billing_cycle: 'year', next_billing_date: '2027-02-01' });
    expect(cycleLabel(quarterly)).toBe('季');
    const all = [item(), quarterly, annual];
    expect(monthSummary(all, '2026-09', today).totals.get('CNY')).toBe(1100);
    expect(monthSummary(all, '2026-10', today).events.map((e) => e.date)).toEqual([
      '2026-10-05',
      '2026-10-14',
    ]);
    expect(monthSummary(all, '2027-02', today).totals.get('CNY')).toBe(2200);
    expect(monthlyCost(all)).toEqual({ CNY: 1558 });
  });
  it('never mixes currencies or includes paused, cancelled, or manual services in automatic charges', () => {
    const all = [
      item(),
      item({ status: 'paused' }),
      item({ status: 'cancelled' }),
      item({ auto_renew: 0 }),
      item({ currency: 'USD', price_minor: 1299 }),
      item({ currency: 'JPY', price_minor: 980 }),
    ];
    const { totals, events } = monthSummary(all, '2026-09', today);
    expect(Object.fromEntries(totals)).toEqual({ CNY: 1100, USD: 1299, JPY: 980 });
    expect(events.filter((e) => !e.charge).map((e) => e.label)).toEqual(['到期']);
    expect(all.filter((i) => matchesFilter(i, 'active'))).toHaveLength(4);
    expect(categoriesFor(all, 'CNY')).toEqual([{ name: '音乐', amount: 2200, count: 2 }]);
  });
  it('includes today and day seven exactly once, and separates completed trials from new renewals', () => {
    const trial = item({
      status: 'trial',
      trial_end_date: '2026-09-03',
      next_billing_date: '2026-09-10',
    });
    expect(trial.days).toBe(0);
    expect(daysLabel(trial.days)).toBe('今天');
    expect(matchesFilter(trial, 'trial')).toBe(true);
    expect(isSoon(trial)).toBe(true);
    expect(isSoon(item({ next_billing_date: '2026-09-10' }))).toBe(true);
    expect(isSoon(item({ next_billing_date: '2026-09-11' }))).toBe(false);
    expect(
      eventsBetween([trial], today, '2026-09-30', today).map((e) => [e.label, e.charge]),
    ).toEqual([
      ['试用结束', false],
      ['续费', true],
    ]);
    const sameDay = item({ trial_end_date: '2026-09-05' });
    expect(monthSummary([sameDay], '2026-09', today).events).toHaveLength(1);
  });
  it('rolls automatic dates forward, but leaves expired subscriptions available for manual renewal', () => {
    const manual = item({ next_billing_date: '2026-08-01', auto_renew: 0 });
    const auto = item({ next_billing_date: '2026-08-01' });
    expect(manual.days).toBe(-33);
    expect(manual.expired).toBe(true);
    expect(manual.active).toBe(false);
    expect(isSoon(manual)).toBe(false);
    expect(nextPeriod(manual, today)).toBe('2026-10-03');
    expect(auto.due).toBe('2026-10-01');
    expect([manual, auto].sort(byDue)[0]).toBe(auto);
    expect(nextPeriod(item({ auto_renew: 0 }), today)).toBe('2026-10-05');
  });
  it('keeps the billing day after February, even if years have elapsed', () => {
    const clamped = item(
      { start_date: '2020-01-31', next_billing_date: '2020-02-29' },
      '2026-03-02',
    );
    expect(clamped.due).toBe('2026-03-31');
    expect(clamped.progress).toBeGreaterThan(0);
    expect(monthSummary([clamped], '2026-02', '2026-03-02').events[0].date).toBe('2026-02-28');
    const first = item({ start_date: '2026-09-03', next_billing_date: today });
    expect(first.progress).toBe(100);
    expect(daysLabel(item({ next_billing_date: '2026-09-04' }).days)).toBe('明天');
  });
  it('counts all scheduled days without jumping over DST or a weekly interval', () => {
    const weekly = item({
      billing_cycle: 'week',
      billing_interval: 2,
      next_billing_date: '2026-09-06',
    });
    const { events, totals } = monthSummary([weekly], '2026-09', today);
    expect(events.map((e) => e.date)).toEqual(['2026-09-06', '2026-09-20']);
    expect(totals.get('CNY')).toBe(2200);
    const daily = item(
      { billing_cycle: 'day', start_date: '2026-03-01', next_billing_date: '2026-03-01' },
      '2026-03-01',
    );
    expect(monthSummary([daily], '2026-03', '2026-03-01').events).toHaveLength(31);
  });
  it('handles missing legacy dates without fabricating a due date or losing a record', () => {
    const service = item({ start_date: '', next_billing_date: '', currency: '', category: '' });
    expect(service.due).toBe('');
    expect(service.currency).toBe('CNY');
    expect(service.category).toBe('未分类');
    expect(isSoon(service)).toBe(false);
    expect(monthSummary([service], '2026-09', today).events).toHaveLength(0);
  });
  it('ends trials without a separate end date on the stored first billing date', () => {
    const trial = item({ status: 'trial', next_billing_date: today });
    expect(trial.trial).toBe(true);
    expect(monthSummary([trial], '2026-09', today).events.map((event) => event.label)).toEqual([
      '试用结束',
    ]);
    const over = item({ status: 'trial', next_billing_date: '2026-09-01' });
    expect(over.trial).toBe(false);
    expect(over.due).toBe('2026-10-01');
    expect(over.active).toBe(true);
    expect(item({ status: 'trial', auto_renew: 0, next_billing_date: '2026-09-01' }).expired).toBe(
      true,
    );
  });
  it('keeps rounded category shares consistent, including zero-price plans', () => {
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentages([104, 66, 28, 50]).reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(percentages([0, 0])).toEqual([0, 0]);
  });
  it('matches old plan names and localized aliases to a unique bundled icon', () => {
    expect(new Set(apps.map((app) => app.name)).size).toBe(apps.length);
    for (const app of apps) expect(findApp(app.name)).toBe(app);
    expect(findApp('  apple MUSIC 家庭版')?.name).toBe('Apple Music');
    expect(findApp('GitHub Copilot Pro')?.name).toBe('GitHub Copilot');
    expect(findApp('B 站大会员')?.name).toBe('哔哩哔哩');
    expect(searchApps('奈飞')[0].name).toBe('Netflix');
    expect(searchApps('quark', '云存储')[0].name).toBe('夸克网盘');
    expect(searchApps('quark', '阅读学习')).toEqual([]);
    expect(findApp('YouTube Music 家庭版')?.name).toBe('YouTube Music');
    expect(findApp('阿里云盘 SVIP')?.name).toBe('阿里云盘');
    expect(findApp('自己的订阅')).toBeUndefined();
  });
});
