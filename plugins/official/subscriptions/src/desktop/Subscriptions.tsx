import { memo, useDeferredValue, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownUp, CalendarDays, LayoutGrid, List, Plus } from 'lucide-react';
import {
  Button,
  Empty,
  FloatingMenu,
  FloatingMenuItem,
  PageLoading,
  QueryError,
  SegmentedControl,
  Select,
} from '@islune/ui';
import { PageHeader } from '../../../../../packages/official-plugin-tools/src/desktop/components/PageHeader';
import { filters, type Subscription } from '../subscriptions';
import { Overview } from './Overview';
import { RenewalCalendar } from './RenewalCalendar';
import { Search } from './Search';
import { ServiceForm } from './ServiceForm';
import { SubscriptionCard } from './SubscriptionCard';
import { useRevealMore } from './useRevealMore';
import './subscriptions.css';

import { type Menu, sorts, useSubscriptionPage } from '../shared/useSubscriptionPage';
import { SubscriptionActions } from '../shared/SubscriptionActions';
const pages = [
  {
    value: 'overview',
    label: '订阅总览',
    icon: <LayoutGrid size={15} />,
  },
  {
    value: 'calendar',
    label: '续费日历',
    icon: <CalendarDays size={15} />,
  },
];
const movement = { duration: 0.2, ease: [0.23, 1, 0.32, 1] as const };
// SegmentedControl generates the active tab's aria-controls ID. Our panels
// live outside the header so that the header can stay still during a slide.
function linkSelectedPanel(panel: HTMLDivElement | null) {
  if (!panel) return;
  // Allow the tab list to finish mounting its collection first.
  const frame = requestAnimationFrame(() => {
    const tab = panel.closest('.sub-page')?.querySelector('[role="tab"][aria-selected="true"]');
    const id = tab?.getAttribute('aria-controls');
    if (id) panel.id = id;
  });
  return () => cancelAnimationFrame(frame);
}

const SubscriptionGrid = memo(function SubscriptionGrid({
  visible,
  today,
  animated,
  list,
  menuId,
  layout,
  onMenu,
  onEdit,
  onRenew,
}: {
  visible: Subscription[];
  today: string;
  animated: boolean;
  list: boolean;
  menuId?: string;
  layout: string;
  onMenu: (menu: Menu) => void;
  onEdit: (item: Subscription) => void;
  onRenew: (item: Subscription) => void;
}) {
  const { limit, hasMore, more, showMore } = useRevealMore(visible.length, 12, '80px');
  // Only remeasure the grid for intentional reordering, not while dismissing a sheet.
  return (
    <>
      <ul className="sub-grid" data-layout={list ? 'list' : 'cards'} aria-label="我的订阅">
        <AnimatePresence mode="popLayout" initial={false}>
          {visible.slice(0, limit).map((item) => (
            <motion.li
              key={item.id}
              layout={animated && !hasMore ? 'position' : false}
              layoutDependency={layout}
              initial={animated ? { opacity: 0, y: 6, scale: 0.97 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={animated ? { opacity: 0, y: -4, scale: 0.97 } : undefined}
              transition={animated ? movement : { duration: 0 }}
            >
              <SubscriptionCard
                item={item}
                today={today}
                menuOpen={menuId === item.id}
                onRenew={onRenew}
                onEdit={onEdit}
                onMenu={onMenu}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {hasMore && (
        <Button className="sub-reveal" ref={more} variant="ghost" onClick={showMore}>
          显示更多订阅
        </Button>
      )}
    </>
  );
});

export default function Subscriptions() {
  const state = useSubscriptionPage();
  const {
    options,
    records,
    today,
    reduced,
    page,
    setPage,
    setSliding,
    calendar,
    moving,
    editor,
    items,
    settlement,
    releaseEditor,
    setMenu,
    openMenu,
    sortAnchor,
    setSortAnchor,
    query,
    setQuery,
    sort,
    setSort,
    setFilter,
    setView,
    filter,
    list,
    visible,
    edit,
    closeEditor,
    showFilter,
    save,
    renew,
    actionItem,
  } = state;
  // Prepare the calendar after the overview's first paint. Both panels retain
  // their local state and don't need to remount when the direction reverses.
  const schedule = useMemo(
    () =>
      records.data ? (
        <RenewalCalendar items={items} today={today} onEdit={edit} settlement={settlement} />
      ) : null,
    [records.data, items, today, edit, settlement],
  );
  const standbySchedule = useDeferredValue(schedule, null);
  if (records.isPending) return <PageLoading label="正在加载订阅" />;
  const animated = !reduced && !query;
  return (
    <div
      className="sub-page"
      onKeyDownCapture={(event) => {
        // Finish the move before Tab traverses the newly selected panel.
        if (moving && event.key === 'Tab') setSliding(false);
      }}
    >
      <PageHeader
        title="订阅管理"
        meta={
          <SegmentedControl
            label="订阅视图"
            value={page}
            options={pages}
            onValueChange={(next) => {
              if (next === page) return;
              setMenu(undefined);
              setSortAnchor(null);
              setSliding(!reduced);
              setPage(next);
            }}
          />
        }
        actions={
          <Button variant="primary" onClick={() => edit()} disabled={!!records.error}>
            <Plus size={23} />
            添加订阅
          </Button>
        }
      />
      {records.error ? (
        <QueryError error={records.error} retry={records.refetch} />
      ) : (
        <div className="sub-viewport" data-moving={moving || undefined}>
          <div
            className="sub-views"
            data-calendar={calendar || undefined}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === 'transform')
                setSliding(false);
            }}
          >
            <div
              className="sub-main"
              role="tabpanel"
              aria-label="订阅总览"
              ref={calendar ? undefined : linkSelectedPanel}
              aria-hidden={calendar || undefined}
            >
              <Overview items={items} today={today} settlement={settlement} onFilter={showFilter} />
              {!items.length ? (
                <p className="sub-empty">当前无任何订阅</p>
              ) : (
                <>
                  <div className="sub-toolbar">
                    <h2>
                      我的订阅 <span>{visible.length}</span>
                    </h2>
                    <Search
                      label="搜索订阅"
                      value={query}
                      onChange={setQuery}
                      placeholder="搜索名称、分类或备注"
                    />
                    <Select
                      className="sub-status"
                      variant="secondary"
                      aria-label="筛选订阅"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      {Object.entries(filters).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    <Button
                      isIconOnly
                      variant="ghost"
                      aria-label="订阅排序"
                      title="订阅排序"
                      aria-expanded={!!sortAnchor}
                      aria-haspopup="menu"
                      onClick={(e) => setSortAnchor(e.currentTarget)}
                    >
                      <ArrowDownUp size={17} />
                    </Button>
                    <FloatingMenu
                      label="订阅排序"
                      anchor={sortAnchor}
                      open={!!sortAnchor}
                      placement="bottom-end"
                      onOpenChange={(open) => {
                        if (!open) setSortAnchor(null);
                      }}
                    >
                      {Object.entries(sorts).map(([id, title]) => (
                        <FloatingMenuItem
                          key={id}
                          checked={sort === id}
                          onSelect={() => setSort(id)}
                        >
                          {title}
                        </FloatingMenuItem>
                      ))}
                    </FloatingMenu>
                    <Button
                      isIconOnly
                      variant="ghost"
                      aria-label={list ? '卡片视图' : '列表视图'}
                      title={list ? '卡片视图' : '列表视图'}
                      onClick={() => setView(list ? 'cards' : 'list')}
                    >
                      {list ? <LayoutGrid size={18} /> : <List size={19} />}
                    </Button>
                  </div>
                  <SubscriptionGrid
                    visible={visible}
                    today={today}
                    animated={animated}
                    list={list}
                    layout={`${list}-${sort}-${filter}`}
                    menuId={actionItem?.id}
                    onMenu={openMenu}
                    onEdit={edit}
                    onRenew={renew}
                  />
                  {!visible.length && (
                    <Empty
                      title={
                        query
                          ? '没有找到匹配的订阅'
                          : filter === 'soon'
                            ? '近 7 天没有订阅到期'
                            : '没有符合条件的订阅'
                      }
                      action={<Button onClick={() => showFilter('all')}>查看全部订阅</Button>}
                    />
                  )}
                </>
              )}
            </div>

            <div
              className="sub-calendar-panel"
              role="tabpanel"
              aria-label="续费日历"
              ref={calendar ? linkSelectedPanel : undefined}
              aria-hidden={!calendar || undefined}
            >
              {calendar ? schedule : standbySchedule}
            </div>
          </div>
        </div>
      )}
      <SubscriptionActions state={state} />
      {editor && (
        <ServiceForm
          key={editor.key}
          item={editor.item}
          open={editor.open}
          defaults={options}
          today={today}
          onSave={save}
          onClose={closeEditor}
          onExited={releaseEditor}
        />
      )}
    </div>
  );
}
