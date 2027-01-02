import { Button, Calendar, parseDate } from '@islune/ui';
import { AppIcon } from '../AppIcon';
import { formatMinor } from '../calculations';
import { shortDate, type SubscriptionEvent } from '../subscriptions';
import { RateNotice } from '../desktop/RateNotice';
import { useRevealMore } from '../desktop/useRevealMore';
import { useRenewals } from '../shared/useRenewals';
import type { SubscriptionState } from '../shared/useSubscriptionPage';

type Props = { state: SubscriptionState };

function Agenda({ state, entries }: Props & { entries: SubscriptionEvent[] }) {
  const { limit, more, hasMore, showMore } = useRevealMore(entries.length, 16);
  return (
    <>
      {!entries.length && <p className="muted">没有续费或到期的订阅</p>}
      {entries.slice(0, limit).map(({ item, date, label }) => (
        <Button
          key={item.id + date}
          className="phone-sub-event"
          variant="ghost"
          onClick={() => state.edit(item)}
        >
          <AppIcon name={item.name} size={33} />
          <span>
            <strong>{item.name}</strong>
            <small>
              {shortDate(date, state.today)} · {label}
            </small>
          </span>
          <b>{formatMinor(item.price_minor, item.currency)}</b>
        </Button>
      ))}
      {hasMore && (
        <Button variant="ghost" ref={more} onClick={showMore}>
          显示更多续费安排
        </Button>
      )}
    </>
  );
}

export function PhoneRenewals({ state }: Props) {
  const { today, settlement, items } = state;
  const { focus, setFocus, selected, setSelected, month, summary } = useRenewals(
    items,
    today,
    settlement,
  );
  if (summary instanceof Error)
    return (
      <p className="error-text" role="alert">
        {summary.message}
      </p>
    );
  const { events, days, totals } = summary;
  const visible = selected ? (days.get(selected) ?? []) : events;
  return (
    <section className="phone-sub-calendar">
      <Calendar
        className="phone-renewals"
        aria-label="续费日历"
        firstDayOfWeek="mon"
        value={selected ? parseDate(selected) : null}
        focusedValue={parseDate(focus)}
        onFocusChange={(value) => {
          const date = value.toString();
          if (!date.startsWith(month)) setSelected('');
          setFocus(date);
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
            本月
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
              const day = date.toString();
              const entries = days.get(day) ?? [];
              return (
                <Calendar.Cell
                  date={date}
                  data-day={day}
                  aria-description={
                    entries.map((e) => e.item.name + ' ' + e.label).join('，') || undefined
                  }
                >
                  {({ formattedDate }) => (
                    <>
                      {formattedDate}
                      {!!entries.length && <i aria-hidden="true" />}
                    </>
                  )}
                </Calendar.Cell>
              );
            }}
          </Calendar.GridBody>
        </Calendar.Grid>
      </Calendar>
      <section className="phone-renew-list" aria-label="续费安排">
        <div className="phone-sub-total">
          <span>{Number(month.slice(5))} 月预计扣费</span>
          <strong>
            {settlement.loading
              ? '—'
              : [...totals].map(([key, value]) => formatMinor(value, key)).join(' · ') ||
                '无自动扣费'}
          </strong>
          {settlement.exchange && (
            <small>
              {settlement.exchange.currency} · {settlement.exchange.date} 参考汇率
            </small>
          )}
        </div>
        <RateNotice settlement={settlement} />
        <div className="phone-sub-section">
          <h2>{selected ? shortDate(selected, today) : '整月安排'}</h2>
          {selected && (
            <Button variant="ghost" onClick={() => setSelected('')}>
              查看整月
            </Button>
          )}
        </div>
        <Agenda key={selected || month} state={state} entries={visible} />
      </section>
    </section>
  );
}
