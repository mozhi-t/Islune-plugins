import { memo, useMemo, useState } from 'react';
import { Button, Dialog, Select } from '@islune/ui';
import { ChevronRight } from 'lucide-react';
import { AppIcon } from '../AppIcon';
import { formatMinor, monthlyCost } from '../calculations';
import {
  categoriesFor,
  categoryColors as colors,
  isSoon,
  monthSummary,
  percentages,
  soonDays,
  type Subscription,
} from '../subscriptions';

function Distribution({ items, currency }: { items: Subscription[]; currency: string }) {
  const [expanded, setExpanded] = useState(false);
  const groups = useMemo(() => categoriesFor(items, currency), [items, currency]);
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  if (!total) return null;
  const shares = percentages(groups.map((group) => group.amount));
  const parts = groups.map((group, i) => ({ ...group, percentage: shares[i] }));
  const segments =
    parts.length <= 4
      ? parts
      : [
          ...parts.slice(0, 3),
          {
            percentage: 100 - shares[0] - shares[1] - shares[2],
            name: '其余分类',
            amount: groups.slice(3).reduce((sum, g) => sum + g.amount, 0),
          },
        ];
  let offset = 0;
  const stops = segments.map(({ amount }, index) => {
    const start = offset;
    offset += (amount / total) * 100;
    return `${colors[index]} ${start}% ${offset}%`;
  });
  return (
    <>
      <Button
        variant="ghost"
        className="sub-distribution"
        aria-label="查看月均费用分类占比"
        onClick={() => setExpanded(true)}
      >
        <span
          className="sub-donut"
          style={{ background: `conic-gradient(${stops.join(',')})` }}
          aria-hidden="true"
        />
        <span className="sub-legend">
          <span className="sub-legend-heading">
            月均费用占比
            <ChevronRight size={14} />
          </span>
          {segments.map((segment, i) => (
            <span key={i} className="sub-legend-row">
              <i style={{ background: colors[i] }} />
              <span>{segment.name}</span>
              <strong>{segment.percentage}%</strong>
            </span>
          ))}
        </span>
      </Button>
      <Dialog
        open={expanded}
        onOpenChange={setExpanded}
        title={`月均费用占比 · ${currency}`}
        size="compact"
      >
        <div className="sub-details">
          {parts.map((group) => (
            <div key={group.name}>
              <strong>{group.name}</strong>
              <span>{group.count} 项</span>
              <b>{formatMinor(group.amount, currency)}</b>
              <span>{group.percentage}%</span>
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}

export const Overview = memo(function Overview({
  items,
  today,
  preferred,
  onFilter,
}: {
  items: Subscription[];
  today: string;
  preferred: string;
  onFilter: (value: string) => void;
}) {
  const [selected, setSelected] = useState('');
  const active = useMemo(() => items.filter((item) => item.active), [items]);
  const soon = useMemo(() => items.filter((item) => isSoon(item)), [items]);
  const summary = useMemo(() => {
    try {
      return { cost: monthlyCost(active), ...monthSummary(active, today.slice(0, 7), today) };
    } catch (err) {
      return err as Error;
    }
  }, [active, today]);
  if (summary instanceof Error)
    return (
      <p role="alert" className="sub-error">
        {summary.message}
      </p>
    );
  const currencies = Object.keys(summary.cost);
  const currency = currencies.includes(selected)
    ? selected
    : currencies.includes(preferred)
      ? preferred
      : (currencies[0] ?? preferred);
  const amount = formatMinor(summary.totals.get(currency) ?? 0, currency);
  const average = formatMinor(summary.cost[currency] ?? 0, currency);
  return (
    <section className="sub-overview" aria-label="订阅概况">
      <div className="sub-forecast">
        <div className="sub-metric-heading">
          <span title="按当月的自动续费日期估算，手动到期不计入扣费。">本月预计扣费</span>
          {currencies.length > 1 && (
            <Select
              aria-label="统计币种"
              value={currency}
              onChange={(e) => setSelected(e.target.value)}
            >
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </div>
        <strong
          className="sub-amount"
          key={amount}
          data-long={amount.length > 12 || undefined}
          aria-live="polite"
        >
          {amount}
        </strong>
        <div className="sub-caption">
          月均 {average}
          {currencies.length > 1 && <span> · 按币种统计</span>}
        </div>
      </div>
      <div className="sub-counts">
        <Button
          variant="ghost"
          className="sub-stat"
          aria-label="查看全部订阅"
          onClick={() => onFilter('all')}
        >
          <span className="sub-metric-heading">订阅总数</span>
          <strong className="sub-amount" key={items.length}>
            {items.length}
          </strong>
          <span className="sub-caption">{active.length} 项有效</span>
        </Button>
        <Button
          variant="ghost"
          className="sub-stat"
          aria-label={`查看 ${soonDays} 天内到期的订阅`}
          onClick={() => onFilter('soon')}
        >
          <span className="sub-metric-heading">
            {soonDays} 天内到期
            {items.length > 0 && <ChevronRight size={15} />}
          </span>
          <strong className="sub-amount" key={soon.length}>
            {soon.length}
          </strong>
          {soon.length ? (
            <span className="sub-stack">
              {soon.slice(0, 4).map((item) => (
                <AppIcon key={item.id} name={item.name} size={24} />
              ))}
              {soon.length > 4 && <span>+{soon.length - 4}</span>}
            </span>
          ) : (
            <span className="sub-caption">暂无到期</span>
          )}
        </Button>
      </div>
      <Distribution items={active} currency={currency} />
    </section>
  );
});
