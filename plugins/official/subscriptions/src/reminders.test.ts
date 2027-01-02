import { describe, expect, it, vi } from 'vitest';
import type { DataRow } from '@islune/plugin-sdk';
import { maintain } from './reminders';

const sample = {
  id: 'manual',
  name: '音乐会员',
  start_date: '2026-01-01',
  next_billing_date: '2026-09-06',
  billing_cycle: 'month',
  billing_interval: 1,
  auto_renew: 0,
  status: 'active',
  reminder_days: 3,
};

function scheduler(...rows: Partial<typeof sample & { trial_end_date: string }>[]) {
  const local: Record<string, unknown> = {};
  const scan = vi.fn(() => rows.map((row) => ({ ...sample, ...row })));
  const merge = vi.fn((_bucket: string, changes: DataRow) => Object.assign(local, changes));
  const occurrences = vi.fn(({ start, timezone }: DataRow) => {
    expect(timezone).toBe('Asia/Shanghai');
    const instant = String(start);
    const at = Date.parse(instant.length === 16 ? instant + '+08:00' : instant);
    const localTime = new Date(at + 8 * 3600000).toISOString();
    return [
      {
        date: localTime.slice(0, 10),
        time: localTime.slice(11, 16),
        at: new Date(at).toISOString(),
      },
    ];
  });
  const context = {
    scan: <T>() => scan() as T[],
    local: <T>() => local as Record<string, T>,
    merge,
    occurrences,
  };
  function run(now = '2026-09-03T04:00:00Z', notifications = true) {
    return maintain(context, { now, timezone: 'Asia/Shanghai', notifications }).notifications;
  }
  return { run, scan, merge, occurrences };
}

describe('subscription notifications', () => {
  it('uses the next charge when no start date was recorded', () => {
    const { run } = scheduler(
      { start_date: '' },
      {
        id: 'recurring',
        start_date: '',
        auto_renew: 1,
        next_billing_date: '2026-08-06',
      },
    );
    const notices = run();
    expect(notices.map((n) => n.id)).toEqual(['manual', 'recurring']);
    for (const notice of notices) {
      expect(notice.body).toContain('2026-09-06');
      expect(notice.at).toBe('2026-09-03T01:00:00.000Z');
    }
  });
  it('does no work without permission, ignores stopped or expired services and honors zero lead time', () => {
    const { run, scan, merge } = scheduler(
      {},
      { id: 'paused', status: 'paused' },
      { id: 'cancelled', status: 'cancelled' },
      { id: 'missed', next_billing_date: '2026-09-02' },
      { id: 'empty', next_billing_date: '' },
      { id: 'future', next_billing_date: '2026-09-07' },
      { id: 'today', next_billing_date: '2026-09-03', reminder_days: 0 },
    );
    expect(run(undefined, false)).toEqual([]);
    expect(scan).not.toHaveBeenCalled();
    const notices = run();
    expect(notices.map((n) => n.id)).toEqual(['manual', 'today']);
    expect(notices[0]).toMatchObject({
      resource: 'services',
      title: '订阅即将到期',
      at: '2026-09-03T01:00:00.000Z',
      persistent: true,
    });
    expect(notices[0].body).toContain('音乐会员');
    expect(notices[0].body).toContain('2026-09-06');
    expect(run(undefined, false)).toEqual([]);
    expect(scan).toHaveBeenCalledTimes(1);
    expect(merge).toHaveBeenCalledTimes(1);
  });
  it('asks the host for 09:00 in the configured timezone, even before local midnight UTC', () => {
    const { run, merge, occurrences } = scheduler({}, { id: 'second' });
    expect(run('2026-09-02T12:00:00Z')).toEqual([]);
    const pending = run('2026-09-02T19:00:00Z');
    expect(pending).toHaveLength(2);
    expect(pending[0].at).toBe('2026-09-03T01:00:00.000Z');
    expect(merge).not.toHaveBeenCalled();
    expect(occurrences.mock.calls.filter(([q]) => q.start === '2026-09-03T09:00')).toHaveLength(1);
    expect(run()).toEqual(pending);
    expect(run('2026-09-03T04:01:00Z')).toEqual(pending);
    expect(run('2026-09-05T04:01:00Z')).toEqual([]);
    expect(merge).toHaveBeenCalledTimes(1);
  });
  it('catches up once for a newly added service already in its reminder window', () => {
    const { run, merge } = scheduler({ next_billing_date: '2026-09-04' });
    const notices = run();
    expect(notices[0].at).toBe('2026-09-03T04:00:00Z');
    expect(run('2026-09-04T02:00:00Z')).toEqual(notices);
    expect(run('2026-09-04T06:00:00Z')).toEqual([]);
    expect(merge).toHaveBeenCalledTimes(1);
  });
  it('uses the trial end first and schedules a fresh automatic reminder each billing cycle', () => {
    const { run } = scheduler({ status: 'trial', trial_end_date: '2026-09-04', auto_renew: 1 });
    expect(run()[0].title).toBe('订阅试用即将结束');
    const payment = run('2026-09-05T03:00:00Z');
    expect(payment[0].title).toBe('订阅即将自动续费');
    expect(payment[0].body).toContain('2026-09-06');
    expect(run('2026-09-07T03:00:00Z')).toEqual([]);
    expect(run('2026-10-03T03:00:00Z')[0].body).toContain('2026-10-06');
  });
  it('projects the same month-end anchor as the overview', () => {
    const { run } = scheduler({ auto_renew: 1, next_billing_date: '2026-01-31' });
    expect(run('2026-02-25T04:00:00Z')[0].body).toContain('2026-02-28');
    expect(run('2026-03-28T04:00:00Z')[0].body).toContain('2026-03-31');
  });
});
