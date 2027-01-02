import { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ChevronRight,
  Ellipsis,
  Funnel,
  LayoutGrid,
  List,
  Plus,
  Search as SearchIcon,
  X,
} from 'lucide-react';
import { usePluginBack } from '@islune/plugin-sdk/ui';
import {
  Button,
  Empty,
  FloatingMenu,
  FloatingMenuItem,
  I18nProvider,
  PageLoading,
  ProgressBar,
  QueryError,
  SegmentedControl,
  Select,
} from '@islune/ui';
import { PhoneHeader, PhonePage } from '@islune/official-plugin-tools/phone';
import { AppIcon, brandStyle } from '../AppIcon';
import { formatMinor } from '../calculations';
import {
  cycleLabel,
  daysLabel,
  eventLabel,
  filters,
  isSoon,
  shortDate,
  soonDays,
  type Subscription,
} from '../subscriptions';
import { RateNotice } from '../desktop/RateNotice';
import { Search } from '../desktop/Search';
import { useRevealMore } from '../desktop/useRevealMore';
import { useCostSummary } from '../shared/useCostSummary';
import { Distribution } from '../shared/Distribution';
import { SubscriptionActions } from '../shared/SubscriptionActions';
import { sorts, useSubscriptionPage, type SubscriptionState } from '../shared/useSubscriptionPage';
import { PhoneServiceForm } from './ServiceForm';
import { PhoneRenewals } from './Renewals';
import './subscriptions.css';

type Props = { state: SubscriptionState };
const pages = [
  { value: 'overview', label: '订阅总览' },
  { value: 'calendar', label: '续费日历' },
];

function Summary({ state, filter }: { state: SubscriptionState; filter: (key: string) => void }) {
  const { items, today, settlement } = state;
  const { currency, loading, choices, unavailable, choose, exchange } = settlement;
  const { active, soon, summary } = useCostSummary(items, today, settlement);
  if (summary instanceof Error)
    return (
      <p className="error-text" role="alert">
        {summary.message}
      </p>
    );
  const amount = loading ? '—' : formatMinor(summary.totals.get(currency) ?? 0, currency);
  return (
    <section aria-label="订阅概况" className="phone-cost">
      <div className="phone-cost-overview">
        <div className="phone-sub-total">
          <div className="phone-sub-currency">
            <span>本月预计扣费</span>
            {choices.length > 1 && (
              <Select
                aria-label={unavailable ? '查看原币金额' : '结算币种'}
                value={currency}
                onChange={(e) => choose(e.target.value)}
              >
                {choices.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </Select>
            )}
          </div>
          <strong aria-live="polite" data-long={amount.length > 11 || undefined}>
            {amount}
          </strong>
          <small>
            {loading
              ? '正在获取参考汇率…'
              : '月均 ' + formatMinor(summary.cost[currency] ?? 0, currency)}
            {unavailable && <span>仅 {currency}</span>}
            {exchange && <span>{exchange.date.slice(5).replace('-', '/')} 参考汇率</span>}
          </small>
        </div>
        {!loading && <Distribution items={active} settlement={settlement} />}
      </div>
      <RateNotice settlement={settlement} />
      {!!items.length && (
        <div className="phone-cost-counts">
          <Button variant="ghost" aria-label="查看全部订阅" onClick={() => filter('all')}>
            <span>
              共 <strong>{items.length}</strong> 项
            </span>
            <span>· {active.length} 项有效</span>
            <ChevronRight size={14} />
          </Button>
          <Button
            variant="ghost"
            aria-label={'查看 ' + soonDays + ' 天内到期的订阅'}
            onClick={() => filter('soon')}
          >
            <span>
              {soonDays} 天内到期 <strong>{soon.length}</strong> 项
            </span>
            <ChevronRight size={14} />
          </Button>
        </div>
      )}
    </section>
  );
}

function Service({ state, item }: Props & { item: Subscription }) {
  const { active, name, due, expired, category, auto_renew } = item;
  const priceId = useId();
  const price = formatMinor(item.price_minor, item.currency);
  const cycle = cycleLabel(item);
  const payment =
    item.billing_interval > 1 && cycle !== '季'
      ? cycle.replace(' 月', ' 个月') + '一次'
      : (cycle === '天' ? '日' : cycle) + '付';
  const status =
    item.status === 'paused'
      ? '已暂停'
      : item.status === 'cancelled'
        ? '已取消'
        : item.trial
          ? '试用中'
          : auto_renew
            ? '自动续费'
            : '手动续费';
  const label = expired ? '已到期' : active && !item.trial ? payment : status;
  const edit = () => state.edit(item);
  const menu = (
    <Button
      className="phone-icon"
      variant="ghost"
      aria-label={name + '更多操作'}
      aria-haspopup="menu"
      aria-expanded={state.actionItem?.id === item.id}
      onClick={(e) => state.openMenu({ anchor: e.currentTarget, item })}
    >
      <Ellipsis size={19} />
    </Button>
  );
  return (
    <li className="phone-service" style={brandStyle(name)} data-inactive={!active || undefined}>
      {state.list ? (
        <>
          <Button
            className="phone-service-row"
            variant="ghost"
            aria-label={'编辑' + name}
            aria-describedby={priceId + '-period ' + priceId}
            data-amount={price.length > 16 ? 'wide' : price.length > 11 ? 'long' : undefined}
            onClick={edit}
          >
            <AppIcon name={name} size={34} />
            <span className="phone-service-name">{name}</span>
            <span className="phone-service-cost">
              <small id={priceId + '-period'}>{label}</small>
              <strong id={priceId}>{price}</strong>
            </span>
          </Button>
          {menu}
        </>
      ) : (
        <>
          <div className="phone-service-title">
            <Button variant="ghost" aria-label={'编辑' + name} onClick={edit}>
              <AppIcon name={name} size={42} />
              <span>
                <strong>{name}</strong>
                <small>
                  {category} · {status}
                </small>
              </span>
            </Button>
            {menu}
          </div>
          <div className="phone-service-info">
            <div>
              <strong>{price}</strong>
              <small> / {cycle}</small>
              <div className="phone-service-time">
                <time dateTime={due || undefined}>
                  {shortDate(due, state.today)}
                  {due && (active || expired) ? ' ' + eventLabel(item) : ''}
                </time>
                <span data-urgent={item.days !== null && item.days <= 1}>
                  {daysLabel(item.days)}
                </span>
              </div>
            </div>
            {!auto_renew && (isSoon(item) || expired) && (
              <Button
                variant="outline"
                aria-label={'为' + name + '续费'}
                onClick={() => void state.renew(item)}
              >
                续费
              </Button>
            )}
          </div>
          {active && due && (
            <ProgressBar aria-label={name + '本期进度'} value={item.progress}>
              <ProgressBar.Track>
                <ProgressBar.Fill />
              </ProgressBar.Track>
            </ProgressBar>
          )}
        </>
      )}
    </li>
  );
}

function Services({ state: s }: Props) {
  const { visible, list, query, sortAnchor, sort } = s;
  const section = useRef<HTMLElement>(null);
  const [searching, setSearching] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState<HTMLButtonElement | null>(null);
  const filtered = s.filter !== 'all';
  const heading = filtered ? filters[s.filter as keyof typeof filters] : '我的订阅';
  const { limit, more, hasMore, showMore } = useRevealMore(visible.length, 16);
  const services = useRef<HTMLUListElement>(null);
  const previousLayout = useRef(list);
  useLayoutEffect(() => {
    const changed = previousLayout.current !== list;
    previousLayout.current = list;
    const root = services.current;
    if (!changed || !root || s.reduced) return;
    // Animate the visible rows only. Layout and hit targets stay at their natural size.
    const easing = getComputedStyle(root).getPropertyValue('--phone-ease').trim();
    const offset = list ? '10px' : '-10px';
    const viewport = root.closest('.phone-scroll')!.getBoundingClientRect();
    const rows = [];
    for (const row of root.children) {
      const rect = row.getBoundingClientRect();
      if (rect.top >= viewport.bottom) break;
      if (rect.bottom > viewport.top) rows.push(row);
    }
    const animations = rows.map((row, index) =>
      row.animate(
        [
          { opacity: 0.25, transform: 'translateY(' + offset + ')' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 220, delay: Math.min(index, 4) * 12, easing, fill: 'backwards' },
      ),
    );
    return () => animations.forEach((animation) => animation.cancel());
  }, [list, s.reduced]);

  function closeSearch() {
    s.setQuery('');
    setSearching(false);
  }
  usePluginBack(
    () => {
      if (s.calendar || s.editor || s.menu || sortAnchor) return false;
      if (filterAnchor) setFilterAnchor(null);
      else if (searching) closeSearch();
      else return false;
      return true;
    },
    { capture: true },
  );
  function filter(value: string) {
    setSearching(false);
    s.showFilter(value);
    section.current?.scrollIntoView({ block: 'start', behavior: s.reduced ? 'instant' : 'smooth' });
  }
  return (
    <>
      <Summary state={s} filter={filter} />
      {!s.items.length ? (
        <p className="phone-sub-empty">当前无任何订阅</p>
      ) : (
        <section ref={section} className="phone-services" aria-label="订阅列表">
          <div className="phone-sub-section">
            <h2>
              {heading} <small>{visible.length}</small>
            </h2>
            <Button
              className="phone-icon"
              variant="ghost"
              aria-label={searching ? '关闭搜索' : '搜索订阅'}
              aria-expanded={searching}
              onClick={() => (searching ? closeSearch() : setSearching(true))}
            >
              {searching ? <X size={18} /> : <SearchIcon size={18} />}
            </Button>
            <Button
              className="phone-icon"
              variant="ghost"
              aria-label="筛选订阅"
              aria-expanded={!!filterAnchor}
              aria-haspopup="menu"
              onClick={(e) => setFilterAnchor(e.currentTarget)}
            >
              <Funnel size={18} fill={filtered ? 'currentColor' : 'none'} />
            </Button>
            <FloatingMenu
              label="筛选订阅"
              anchor={filterAnchor}
              open={!!filterAnchor}
              placement="bottom-end"
              onOpenChange={(open) => {
                if (!open) setFilterAnchor(null);
              }}
            >
              {Object.entries(filters).map(([id, label]) => (
                <FloatingMenuItem
                  key={id}
                  checked={s.filter === id}
                  onSelect={() => s.setFilter(id)}
                >
                  {label}
                </FloatingMenuItem>
              ))}
            </FloatingMenu>
            <Button
              className="phone-icon"
              variant="ghost"
              aria-label="订阅排序"
              aria-expanded={!!sortAnchor}
              aria-haspopup="menu"
              onClick={(e) => s.setSortAnchor(e.currentTarget)}
            >
              <ArrowDownUp size={18} />
            </Button>
            <FloatingMenu
              label="订阅排序"
              anchor={sortAnchor}
              open={!!sortAnchor}
              placement="bottom-end"
              onOpenChange={(open) => {
                if (!open) s.setSortAnchor(null);
              }}
            >
              {Object.entries(sorts).map(([id, label]) => (
                <FloatingMenuItem key={id} checked={sort === id} onSelect={() => s.setSort(id)}>
                  {label}
                </FloatingMenuItem>
              ))}
            </FloatingMenu>
            <Button
              className="phone-icon"
              variant="ghost"
              aria-label={list ? '卡片视图' : '列表视图'}
              onClick={() => s.setView(list ? 'cards' : 'list')}
            >
              {list ? <LayoutGrid size={18} /> : <List size={19} />}
            </Button>
          </div>
          {searching && (
            <div className="phone-sub-search">
              <Search
                autoFocus
                label="搜索订阅"
                value={query}
                onChange={s.setQuery}
                placeholder="名称或备注"
              />
            </div>
          )}
          <ul
            ref={services}
            className="phone-service-list"
            data-layout={list ? 'list' : 'cards'}
            aria-label="我的订阅"
          >
            {visible.slice(0, limit).map((item) => (
              <Service key={item.id} item={item} state={s} />
            ))}
          </ul>
          {!visible.length && (
            <Empty title="没有匹配的订阅" description="试试更改筛选条件或搜索词。" />
          )}
          {hasMore && (
            <Button ref={more} variant="ghost" onClick={showMore}>
              显示更多订阅
            </Button>
          )}
        </section>
      )}
    </>
  );
}

export default function Subscriptions() {
  const state = useSubscriptionPage('list');
  const { editor, records, calendar } = state;
  // Android can park a page while a refetch is starting. Keep the last
  // successful view mounted until the host resumes it and requests fresh data.
  const paused =
    records.isRefetchError && 'code' in records.error && records.error.code === 'INACTIVE';
  const error = paused ? null : records.error;
  return (
    <I18nProvider locale="zh-CN">
      <PhonePage className="phone-subscriptions">
        <PhoneHeader title="订阅管理">
          <Button
            variant="primary"
            className="phone-add-service"
            aria-label="添加订阅"
            onClick={() => state.edit()}
            disabled={!!error}
          >
            <Plus size={18} />
            添加订阅
          </Button>
        </PhoneHeader>
        <div className="phone-sub-tabs">
          <SegmentedControl
            label="订阅视图"
            value={state.page}
            options={pages}
            onValueChange={(next) => {
              state.setMenu(undefined);
              state.setSortAnchor(null);
              state.setPage(next);
            }}
          />
        </div>
        {records.isPending ? (
          <PageLoading label="正在加载订阅" />
        ) : error ? (
          <QueryError error={error} retry={records.refetch} />
        ) : (
          <div className="phone-sub-panels" data-calendar={calendar} data-reduced={state.reduced}>
            <div
              className="phone-scroll"
              role="tabpanel"
              aria-label="订阅总览"
              inert={calendar}
              aria-hidden={calendar}
            >
              <div className="phone-sub-inner">
                <Services state={state} />
              </div>
            </div>
            <div
              className="phone-scroll"
              role="tabpanel"
              aria-label="续费日历"
              inert={!calendar}
              aria-hidden={!calendar}
            >
              <div className="phone-sub-inner">
                <PhoneRenewals state={state} />
              </div>
            </div>
          </div>
        )}
        <SubscriptionActions state={state} />
        {editor && (
          <PhoneServiceForm
            key={editor.key}
            item={editor.item}
            open={editor.open}
            defaults={state.options}
            today={state.today}
            onSave={state.save}
            onClose={state.closeEditor}
            onExited={state.releaseEditor}
          />
        )}
      </PhonePage>
    </I18nProvider>
  );
}
