import './widget.css';
import { Select } from '@islune/ui';
import { Link } from 'react-router';
import { addDays, format } from 'date-fns';
import { Field } from '@islune/ui';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import {
  number,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  actualSpend,
  billingDates,
  expectedSpend,
  formatMinor,
  monthlyCost,
  type Payment,
  type Service,
} from '../desktop/calculations';
import {
  type WidgetProps,
  type WidgetSettingsProps,
  WidgetOptions,
  WidgetEmpty,
  WidgetError,
  useCount,
  windowDays,
  useRowLimit,
} from '@islune/official-plugin-tools/widget';
const aliases: Record<string, string> = {
  'subscriptions.cost': 'monthly-cost',
  'subscriptions.upcoming': 'upcoming-bills',
  'subscriptions.expiring': 'expiring-services',
  'subscriptions.count': 'subscription-count',
  'subscriptions.categories': 'category-expenses',
};

export function Widget({ widget }: WidgetProps) {
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return <SubscriptionsWidget id={id} settings={widget.settings} />;
}

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget, onChange } = props;
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  const withSelector = id !== 'subscription-count';
  const records = useRecords(widget.pluginId, 'services', {}, withSelector);
  const settings = widget.settings;
  const update = (key: string, value: unknown) => onChange({ ...settings, [key]: value });
  const currencies = [...new Set(records.rows.map((row) => text(row, 'currency')).filter(Boolean))];
  return (
    <WidgetOptions
      {...props}
      rows={!['monthly-cost', 'subscription-count'].includes(id)}
      days={['upcoming-bills', 'expiring-services'].includes(id)}
    >
      {withSelector && (
        <Field label="统计币种" hint="多币种按币种分别展示，不使用隐含汇率。">
          <Select
            className="input"
            value={String(settings.currency || '')}
            onChange={(event) => update('currency', event.target.value)}
          >
            <option value="">{id === 'category-expenses' ? '首个有效订阅币种' : '所有币种'}</option>
            {currencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </Field>
      )}
    </WidgetOptions>
  );
}
function asService(row: Row): Service {
  return {
    id: row.id,
    price_minor: number(row, 'price_minor'),
    currency: text(row, 'currency', 'CNY'),
    billing_cycle: text(row, 'billing_cycle', 'month'),
    billing_interval: number(row, 'billing_interval', 1),
    start_date: text(row, 'start_date'),
    next_billing_date: text(row, 'next_billing_date'),
    status: text(row, 'status', 'active'),
    auto_renew: number(row, 'auto_renew', 1),
    trial_end_date: text(row, 'trial_end_date'),
  };
}
function SubscriptionsWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 43);
  const records = useRecords('official.subscriptions', 'services');
  const payments = useRecords('official.subscriptions', 'payments');
  const count = useCount('official.subscriptions', 'services');
  const active = useCount('official.subscriptions', 'services', {
    status: 'active',
  });
  const trialCount = records.rows.filter(
    (row) =>
      text(row, 'status') === 'trial' ||
      (text(row, 'status', 'active') === 'active' &&
        text(row, 'trial_end_date') >= format(new Date(), 'yyyy-MM-dd')),
  ).length;
  if (
    records.error ||
    (id === 'monthly-cost' && payments.error) ||
    (id === 'subscription-count' && (count.error || active.error))
  )
    return (
      <WidgetError
        error={(records.error || payments.error || count.error || active.error)!}
        retry={() => {
          void records.refetch();
          void payments.refetch();
          void count.refetch();
          void active.refetch();
        }}
      />
    );
  if (records.isPending) return <div className="widget-empty">正在读取订阅…</div>;
  if (id === 'subscription-count' && (count.isPending || active.isPending))
    return <div className="widget-empty">正在统计订阅…</div>;
  if (id === 'subscription-count')
    return (
      <Link to="/subscriptions" className="simple-count">
        <b className="widget-figure">{count.data?.count ?? 0}</b>
        <span>
          {active.data?.count ?? 0} 有效 · {trialCount} 试用
        </span>
      </Link>
    );
  const services = records.rows.map(asService);
  const today = format(new Date(), 'yyyy-MM-dd');
  const until = format(addDays(new Date(), windowDays(settings)), 'yyyy-MM-dd');
  const selected = typeof settings.currency === 'string' ? settings.currency : '';
  try {
    if (id === 'monthly-cost') {
      const month = today.slice(0, 7);
      const cost = monthlyCost(services);
      const paymentValues: Payment[] = payments.rows.map((row) => ({
        amount_minor: number(row, 'amount_minor'),
        currency: text(row, 'currency', 'CNY'),
        paid_at: text(row, 'paid_at'),
      }));
      const actual = actualSpend(paymentValues, month);
      const expected = expectedSpend(services, month);
      const currencies = [
        ...new Set([...Object.keys(cost), ...Object.keys(actual), ...Object.keys(expected)]),
      ].filter((currency) => !selected || currency === selected);
      if (!currencies.length)
        return <WidgetEmpty to="/subscriptions">添加订阅后查看月度开销</WidgetEmpty>;
      return (
        <>
          {currencies.slice(0, 3).map((currency) => (
            <Link className="monthly-figure" key={currency} to="/subscriptions">
              <b>
                {formatMinor(cost[currency] || 0, currency)}
                <small> / 月</small>
              </b>
              <span>
                本月实际
                <strong>{formatMinor(actual[currency] || 0, currency)}</strong>
              </span>
              <span>
                预计支出
                <strong>{formatMinor(expected[currency] || 0, currency)}</strong>
              </span>
            </Link>
          ))}
        </>
      );
    }
    if (id === 'category-expenses') {
      const currency =
        selected ||
        (records.rows.find((row) => text(row, 'status', 'active') === 'active')
          ?.currency as string) ||
        'CNY';
      const groups = new Map<string, Service[]>();
      for (const row of records.rows.filter(
        (row) =>
          text(row, 'status', 'active') === 'active' && text(row, 'currency', 'CNY') === currency,
      )) {
        const category = text(row, 'category') || '未分类';
        groups.set(category, [...(groups.get(category) || []), asService(row)]);
      }
      const values = [...groups]
        .map(([name, items]) => ({
          name,
          amount: monthlyCost(items)[currency] || 0,
        }))
        .sort((a, b) => b.amount - a.amount);
      const max = Math.max(1, ...values.map((value) => value.amount));
      if (!values.length)
        return <WidgetEmpty to="/subscriptions">没有此币种的分类支出</WidgetEmpty>;
      return (
        <>
          {values.slice(0, capacity).map((value) => (
            <Link className="category-share" key={value.name} to="/subscriptions">
              <span>
                <span>{value.name}</span>
                <strong>{formatMinor(value.amount, currency)}</strong>
              </span>
              <span className="completion-track">
                <i style={{ width: (100 * value.amount) / max + '%' }} />
              </span>
            </Link>
          ))}
        </>
      );
    }
    const upcoming =
      id === 'upcoming-bills'
        ? services
            .flatMap((service) =>
              billingDates(service, today, until).map((date) => ({
                id: `${service.id}:${date}`,
                source: service.id,
                date,
                title: text(
                  records.rows.find((row) => row.id === service.id)!,
                  'name',
                ),
                amount: service.price_minor,
                currency: service.currency,
                label: '扣费',
              })),
            )
            .sort((a, b) => a.date.localeCompare(b.date))
        : records.rows
            .filter((row) => ['active', 'trial'].includes(text(row, 'status', 'active')))
            .map((row) => {
              const dates = [
                { date: text(row, 'trial_end_date'), label: '试用结束' },
                { date: text(row, 'cancel_before_date'), label: '取消截止' },
                { date: text(row, 'next_billing_date'), label: '续期日期' },
              ]
                .filter((item) => item.date >= today)
                .sort((a, b) => a.date.localeCompare(b.date));
              return {
                id: row.id,
                source: row.id,
                date: dates[0]?.date || '',
                title: text(row, 'name'),
                amount: number(row, 'price_minor'),
                currency: text(row, 'currency', 'CNY'),
                label: dates[0]?.label || '到期',
              };
            })
            .filter((row) => row.date >= today && row.date <= until)
            .sort((a, b) => a.date.localeCompare(b.date));
    const rows = upcoming.filter((row) => !selected || row.currency === selected);
    if (!rows.length)
      return (
        <WidgetEmpty to="/subscriptions">
          未来 {windowDays(settings)} 天没有
          {id === 'upcoming-bills' ? '预计扣费' : '即将到期的服务'}
        </WidgetEmpty>
      );
    return (
      <>
        {rows.slice(0, capacity).map((row) => (
          <Link
            className="bill-entry"
            title={row.title}
            key={row.id}
            to={`/subscriptions?id=${encodeURIComponent(row.source)}`}
          >
            <time>
              {row.date.slice(8)}
              <small>{Number(row.date.slice(5, 7))}月</small>
            </time>
            <div className="bill-service">
              <span>{row.title}</span>
              <small>{row.label}</small>
            </div>
            <span className="bill-price">{formatMinor(row.amount, row.currency)}</span>
          </Link>
        ))}
      </>
    );
  } catch (error) {
    return <WidgetError error={error as Error} retry={records.refetch} />;
  }
}
