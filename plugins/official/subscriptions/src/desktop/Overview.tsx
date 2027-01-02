import { useCostSummary } from '../shared/useCostSummary';
import { memo } from 'react';
import { Button, Select } from '@islune/ui';
import { ChevronRight } from 'lucide-react';
import { AppIcon } from '../AppIcon';
import { formatMinor } from '../calculations';
import type { Settlement } from '../useSettlement';
import { RateNotice } from './RateNotice';
import { soonDays, type Subscription } from '../subscriptions';

import { Distribution } from '../shared/Distribution';
export const Overview = memo(function Overview({
  items,
  today,
  settlement,
  onFilter,
}: {
  items: Subscription[];
  today: string;
  settlement: Settlement;
  onFilter: (value: string) => void;
}) {
  const { currency, exchange, loading, unavailable, choices, choose } = settlement;
  const { active, soon, summary } = useCostSummary(items, today, settlement);
  if (summary instanceof Error)
    return (
      <p role="alert" className="sub-error">
        {summary.message}
      </p>
    );
  const amount = loading ? '—' : formatMinor(summary.totals.get(currency) ?? 0, currency);
  const average = formatMinor(summary.cost[currency] ?? 0, currency);
  return (
    <>
      <section className="sub-overview" aria-label="订阅概况">
        <div className="sub-forecast">
          <div className="sub-metric-heading">
            <span title="按当月的自动续费日期估算，手动到期不计入扣费。">本月预计扣费</span>
            {choices.length > 1 && (
              <Select
                aria-label={unavailable ? '查看原币金额' : '结算币种'}
                value={currency}
                onChange={(e) => choose(e.target.value)}
              >
                {choices.map((c) => (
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
            {loading ? '正在获取参考汇率…' : '月均 ' + average}
            {unavailable && <span>· 仅 {currency}</span>}
            {exchange && (
              <span title={exchange.date + ' · Frankfurter 参考汇率，实际扣费以账单为准'}>
                · {exchange.date.slice(5).replace('-', '/')} 参考汇率
              </span>
            )}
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
        {loading ? (
          <Button variant="ghost" className="sub-distribution" disabled aria-hidden="true">
            <span className="sub-donut" />
            <span className="sub-legend">
              <span className="sub-legend-heading">
                月均费用占比
                <ChevronRight size={14} />
              </span>
            </span>
          </Button>
        ) : (
          <Distribution items={active} settlement={settlement} />
        )}
      </section>
      <RateNotice settlement={settlement} />
    </>
  );
});
