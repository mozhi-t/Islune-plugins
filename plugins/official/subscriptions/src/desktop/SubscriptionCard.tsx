import { memo } from 'react';
import { Button, Card, ProgressBar } from '@islune/ui';
import { CalendarDays, Ellipsis } from 'lucide-react';
import { AppIcon, brandStyle } from '../AppIcon';
import { formatMinor } from '../calculations';
import {
  cycleLabel,
  daysLabel,
  eventLabel,
  isSoon,
  shortDate,
  type Subscription,
} from '../subscriptions';

export const SubscriptionCard = memo(function SubscriptionCard({
  item,
  today,
  onEdit,
  onRenew,
  menuOpen,
  onMenu,
}: {
  item: Subscription;
  today: string;
  onRenew: (item: Subscription) => void;
  onEdit: (item: Subscription) => void;
  menuOpen: boolean;
  onMenu: (value: { anchor: HTMLButtonElement; item: Subscription }) => void;
}) {
  const { name, category, due, days, active, expired } = item;
  const status =
    item.status === 'paused'
      ? '已暂停'
      : item.status === 'cancelled'
        ? '已取消'
        : item.trial
          ? '试用中'
          : item.auto_renew
            ? '自动续费'
            : '手动续费';
  const price = formatMinor(item.price_minor, item.currency);
  const label = daysLabel(days);
  const date = shortDate(due, today);
  return (
    <article
      className="sub-card"
      aria-label={name}
      data-disabled={!active || undefined}
      style={brandStyle(name)}
    >
      <Card>
        <div className="sub-card-head">
          <AppIcon name={name} />
          <div className="sub-identity">
            <strong className="sub-title" title={name}>
              {name}
            </strong>
            <span className="sub-meta" title={category}>
              {category}
              {(active || expired) && ' · ' + status}
            </span>
          </div>
        </div>
        <Button
          variant="ghost"
          className="sub-open"
          aria-label={`编辑${name}`}
          title={name}
          onClick={() => onEdit(item)}
        />
        <Button
          variant="ghost"
          className="sub-more"
          aria-label={`${name}更多操作`}
          isIconOnly
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => onMenu({ anchor: e.currentTarget, item })}
        >
          <Ellipsis size={19} />
        </Button>
        <div className="sub-price">
          <strong data-long={price.length > 12 || undefined}>{price}</strong>
          <span>/ {cycleLabel(item)}</span>
          {!item.auto_renew && (isSoon(item) || expired) && (
            <Button
              className="sub-renew"
              variant="ghost"
              aria-label={`为${name}续费`}
              title="更新下次到期日期"
              onClick={() => onRenew(item)}
            >
              续费
            </Button>
          )}
        </div>
        <div className="sub-time">
          <span>
            <CalendarDays size={14} />
            <time dateTime={due || undefined}>{date}</time>
            {due && (active || expired) && eventLabel(item)}
          </span>
          <strong data-urgent={(days !== null && days <= 1) || undefined}>
            {label || (!active ? status : '')}
          </strong>
        </div>
        <ProgressBar aria-label={`${name}本期进度`} className="sub-track" value={item.progress}>
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
      </Card>
    </article>
  );
});
