import { useMemo, useState } from 'react';
import { Button, Calendar, I18nProvider, parseDate } from '@islune/ui';
import { AppIcon } from '../AppIcon';
import { formatMinor } from '../calculations';
import type { Settlement } from '../useSettlement';
import { RateNotice } from './RateNotice';
import {
  monthSummary,
  shortDate,
  type Subscription,
  type SubscriptionEvent,
} from '../subscriptions';
import { useRevealMore } from './useRevealMore';

// The calendar is prepared off-screen for the next slide. Keep its event list
// bounded even when hundreds of subscriptions renew on the same day.
function Agenda({
  entries,
  today,
  onEdit,
}: {
  entries: SubscriptionEvent[];
  today: string;
  onEdit: (item: Subscription) => void;
}) {
  const { limit, hasMore, more, showMore } = useRevealMore(entries.length, 16, '80px');
  return (
    <div className="sub-events">
      {!entries.length && <p className="muted">没有续费或到期的订阅</p>}
      {entries.slice(0, limit).map(({ item, date, label }) => (
        <Button
          key={item.id + date}
          className="sub-event"
          variant="ghost"
          onClick={() => onEdit(item)}
        >
          <AppIcon name={item.name} size={34} />
          <span>
            <strong>{item.name}</strong>
            <small>
              <time dateTime={date}>{shortDate(date, today)}</time> · {label}
            </small>
          </span>
          <b>{formatMinor(item.price_minor, item.currency)}</b>
        </Button>
      ))}
      {hasMore && (
        <Button ref={more} variant="ghost" onClick={showMore}>
          显示更多续费安排
        </Button>
      )}
    </div>
  );
}

export function RenewalCalendar({
  items,
  today,
  onEdit,
  settlement,
}: {
  items: Subscription[];
  today: string;
  onEdit: (item: Subscription) => void;
  settlement: Settlement;
}) {
  const { exchange, loading } = settlement;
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
  if (summary instanceof Error)
    return (
      <p role="alert" className="sub-error">
        {summary.message}
      </p>
    );
  const { events, totals, days } = summary;
  const visible = selected ? (days.get(selected) ?? []) : events;
  return (
    <I18nProvider locale="zh-CN">
      <div className="sub-schedule">
        <Calendar
          className="sub-calendar"
          aria-label="续费日历"
          firstDayOfWeek="mon"
          value={selected ? parseDate(selected) : null}
          focusedValue={parseDate(focus)}
          onFocusChange={(value) => {
            const next = value.toString();
            if (!next.startsWith(month)) setSelected('');
            setFocus(next);
          }}
          onChange={(value) => setSelected(value?.toString() ?? '')}
        >
          <Calendar.Header>
            <Calendar.Heading />
            <Button
              slot={null}
              variant="ghost"
              onClick={() => {
                setSelected('');
                setFocus(today);
              }}
            >
              回到本月
            </Button>
            <Calendar.NavButton slot="previous" aria-label="上个月" />
            <Calendar.NavButton slot="next" aria-label="下个月" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>
              {(date) => {
                const key = date.toString();
                const entries = days.get(key) ?? [];
                return (
                  <Calendar.Cell
                    date={date}
                    data-day={key}
                    aria-description={
                      entries.map((e) => e.item.name + ' ' + e.label).join('，') || undefined
                    }
                  >
                    {({ formattedDate }) => (
                      <>
                        <span>{formattedDate}</span>
                        <span className="sub-day-icons" aria-hidden="true">
                          {entries.slice(0, 2).map((e) => (
                            <AppIcon key={e.item.id} name={e.item.name} size={21} />
                          ))}
                          {entries.length > 2 && <small>+{entries.length - 2}</small>}
                        </span>
                      </>
                    )}
                  </Calendar.Cell>
                );
              }}
            </Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
        <section className="sub-agenda" aria-label="续费安排">
          <div className="sub-monthly">
            <span>{Number(month.slice(5))} 月预计扣费</span>
            <strong key={month}>
              {loading
                ? '—'
                : [...totals]
                    .map(([currency, amount]) => formatMinor(amount, currency))
                    .join(' · ') || '无自动扣费'}
            </strong>
            {loading && <small>正在获取参考汇率…</small>}
            {exchange && (
              <small>
                {exchange.currency} · {exchange.date} 参考汇率
              </small>
            )}
            <RateNotice settlement={settlement} />
          </div>
          <div className="sub-agenda-head">
            <h2>{selected ? shortDate(selected, today) : '整月安排'}</h2>
            {selected && (
              <Button variant="ghost" onClick={() => setSelected('')}>
                查看整月
              </Button>
            )}
          </div>
          <Agenda key={selected || month} entries={visible} today={today} onEdit={onEdit} />
        </section>
      </div>
    </I18nProvider>
  );
}
