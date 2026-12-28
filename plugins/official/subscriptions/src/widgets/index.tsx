import './widget.css';
import type { CSSProperties } from 'react';
import { Field, ProgressBar, Select } from '@islune/ui';
import { Link } from 'react-router';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import { text } from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  type WidgetProps,
  type WidgetSettingsProps,
  WidgetOptions,
  WidgetEmpty,
  WidgetError,
  windowDays,
  useRowLimit,
} from '@islune/official-plugin-tools/widget';
import { AppIcon, brandStyle } from '../AppIcon';
import { formatMinor, isoDay, monthlyCost, validDay } from '../calculations';
import {
  categoriesFor,
  categoryColors,
  daysLabel,
  eventLabel,
  eventsBetween,
  isSoon,
  monthSummary,
  shortDate,
  soonDays,
  type Subscription,
} from '../subscriptions';
import { useSubscriptions } from '../useSubscriptions';

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget, onChange } = props;
  const id = widget.widgetId;
  const withSelector = id !== 'subscription-count';
  const records = useRecords(widget.pluginId, 'services', {}, withSelector);
  const settings = widget.settings;
  const currencies = [...new Set(records.rows.map((row) => text(row, 'currency')).filter(Boolean))];
  return (
    <WidgetOptions
      {...props}
      rows={!['monthly-cost', 'subscription-count'].includes(id)}
      days={['upcoming-bills', 'expiring-services'].includes(id)}
    >
      {withSelector && (
        <Field label="统计币种" hint="不同币种分别统计，不折算汇率。">
          <Select
            value={String(settings.currency || '')}
            onChange={(event) => onChange({ ...settings, currency: event.target.value })}
          >
            <option value="">
              {id === 'category-expenses' ? '首个有效订阅的币种' : '所有币种'}
            </option>
            {currencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </Field>
      )}
    </WidgetOptions>
  );
}

function Logos({ items }: { items: Subscription[] }) {
  return (
    <span className="sub-widget-logos">
      {items.slice(0, 3).map((item) => (
        <AppIcon key={item.id} name={item.name} size={24} />
      ))}
    </span>
  );
}
export function Widget({ widget }: WidgetProps) {
  const { widgetId: id, settings } = widget;
  const capacity = useRowLimit(settings, id === 'category-expenses' ? 43 : 51);
  const { records, today, items } = useSubscriptions();
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (records.isPending) return <div className="widget-empty">正在读取订阅…</div>;
  const selected = typeof settings.currency === 'string' ? settings.currency : '';
  const active = items.filter(
    (item) =>
      item.active && (!selected || item.currency === selected || id === 'subscription-count'),
  );
  const soon = active.filter((item) => isSoon(item));
  if (!items.length) return <WidgetEmpty to="/subscriptions">添加第一项订阅</WidgetEmpty>;
  if (id === 'subscription-count') {
    return (
      <Link
        to="/subscriptions"
        className="sub-widget-count"
        aria-label={`共 ${items.length} 项订阅，${active.length} 项有效，${soon.length} 项在 ${soonDays} 天内到期`}
      >
        <span>
          <b key={items.length}>{items.length}</b>
          <Logos items={active} />
        </span>
        <small>
          {active.length} 项有效 · {soon.length} 项即将到期
        </small>
      </Link>
    );
  }
  const empty = (
    <WidgetEmpty to="/subscriptions">
      {selected ? `暂无 ${selected} 有效订阅` : '暂无有效订阅'}
    </WidgetEmpty>
  );
  if (!active.length) return empty;
  try {
    if (id === 'monthly-cost') {
      const cost = monthlyCost(active);
      const currencies = Object.keys(cost);
      const { totals } = monthSummary(active, today.slice(0, 7), today);
      return (
        <Link
          to="/subscriptions"
          className="sub-widget-fees"
          data-multiple={currencies.length > 1 || undefined}
        >
          {currencies.map((currency) => {
            const value = formatMinor(totals.get(currency) ?? 0, currency);
            return (
              <span className="sub-widget-fee" key={currency}>
                <b key={value} data-long={value.length > 10 || undefined}>
                  {value}
                </b>
                <small>月均 {formatMinor(cost[currency], currency)}</small>
              </span>
            );
          })}
          {currencies.length === 1 && (
            <span className="sub-widget-summary">
              <Logos items={soon} />
              <small>
                {soonDays} 天内到期 {soon.length} 项
              </small>
            </span>
          )}
        </Link>
      );
    }
    if (id === 'category-expenses') {
      const currency = selected || active[0].currency;
      const groups = categoriesFor(active, currency);
      const total = groups.reduce((sum, group) => sum + group.amount, 0);
      return (
        <div className="sub-widget-rows">
          {groups.slice(0, capacity).map((group, index) => (
            <Link
              key={group.name}
              to="/subscriptions"
              className="sub-widget-category"
              style={
                { '--sub-brand': categoryColors[index % categoryColors.length] } as CSSProperties
              }
            >
              <span>
                <strong>{group.name}</strong>
                <small>{group.count} 项</small>
                <b>{formatMinor(group.amount, currency)}</b>
              </span>
              <ProgressBar
                value={group.amount}
                maxValue={Math.max(1, total)}
                aria-label={group.name + '月均费用占比'}
              >
                <ProgressBar.Track>
                  <ProgressBar.Fill />
                </ProgressBar.Track>
              </ProgressBar>
            </Link>
          ))}
        </div>
      );
    }
    const days = windowDays(settings);
    const until = isoDay(addDays(parseISO(today), days));
    const charges = id === 'upcoming-bills';
    const entries = charges
      ? eventsBetween(active, today, until, today).filter((event) => event.charge)
      : active
          .map((item) => {
            const cancel = text(item.row, 'cancel_before_date');
            if (validDay(cancel) && cancel >= today && cancel <= item.due)
              return { item, date: cancel, label: '取消截止' };
            return { item, date: item.due, label: eventLabel(item) };
          })
          .filter(({ date }) => date >= today && date <= until)
          .sort((a, b) => a.date.localeCompare(b.date));
    if (!entries.length)
      return (
        <WidgetEmpty to="/subscriptions">
          未来 {days} 天没有{charges ? '自动扣费' : '即将到期的订阅'}
        </WidgetEmpty>
      );
    return (
      <div className="sub-widget-rows">
        {entries.slice(0, capacity).map(({ item, date, label }) => {
          const countdown = daysLabel(differenceInCalendarDays(parseISO(date), parseISO(today)));
          const when = shortDate(date, today) + label;
          const detail = charges ? `${when} · ${countdown}` : `${countdown} · ${when}`;
          return (
            <Link
              key={item.id + date}
              className="sub-widget-event"
              style={brandStyle(item.name)}
              title={item.name + ' · ' + detail}
              to={`/subscriptions?id=${encodeURIComponent(item.id)}`}
            >
              <AppIcon name={item.name} size={32} />
              <span>
                <strong>{item.name}</strong>
                <small>{detail}</small>
              </span>
              <b>{formatMinor(item.price_minor, item.currency)}</b>
            </Link>
          );
        })}
      </div>
    );
  } catch (error) {
    return <WidgetError error={error as Error} retry={records.refetch} />;
  }
}
