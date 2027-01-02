import { useMemo, useState, type CSSProperties } from 'react';
import { Button, Dialog } from '@islune/ui';
import { ChevronRight } from 'lucide-react';
import { formatMinor } from '../calculations';
import type { Settlement } from '../useSettlement';
import {
  categoriesFor,
  categoryColors as colors,
  percentages,
  type Subscription,
} from '../subscriptions';

import './distribution.css';
export function Distribution({
  items,
  settlement,
}: {
  items: Subscription[];
  settlement: Settlement;
}) {
  const { currency, exchange } = settlement;
  const [expanded, setExpanded] = useState(false);
  const groups = useMemo(
    () => categoriesFor(items, currency, exchange),
    [items, currency, exchange],
  );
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
          {parts.map((group, index) => (
            <div
              key={group.name}
              style={
                { '--sub-slice': colors[Math.min(index, segments.length - 1)] } as CSSProperties
              }
            >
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
