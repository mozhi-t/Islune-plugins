import {
  memo,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownUp,
  CalendarDays,
  CalendarPlus,
  LayoutGrid,
  List,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Button,
  confirmDialog,
  Empty,
  FloatingMenu,
  FloatingMenuItem,
  FloatingMenuSeparator,
  PageLoading,
  QueryError,
  SegmentedControl,
  Select,
  useReducedUiMotion,
} from '@islune/ui';
import { PageHeader } from '../../../../../packages/official-plugin-tools/src/desktop/components/PageHeader';
import { usePluginOptions } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/plugin-management';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { normalize } from '../apps';
import {
  compareName,
  filters,
  matchesFilter,
  nextPeriod,
  pluginId,
  shortDate,
  type Subscription,
} from '../subscriptions';
import { useSubscriptions } from '../useSubscriptions';
import { useSettlement } from '../useSettlement';
import { Overview } from './Overview';
import { RenewalCalendar } from './RenewalCalendar';
import { Search } from './Search';
import { ServiceForm } from './ServiceForm';
import { SubscriptionCard } from './SubscriptionCard';
import { useRevealMore } from './useRevealMore';
import './subscriptions.css';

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
const sorts = { due: '按到期日期', name: '按服务名称', price: '按价格从高到低（同币种）' };
const movement = { duration: 0.2, ease: [0.23, 1, 0.32, 1] as const };
type Editor = { key: number; open: boolean; item?: Subscription; snapshot?: Subscription[] };
type Menu = { anchor: HTMLButtonElement; item: Subscription };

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
  const options = usePluginOptions(pluginId);
  const { records, today, items: current } = useSubscriptions();
  const notify = useAppStore((s) => s.notify);
  const reduced = useReducedUiMotion();
  const [page, setPage] = useState('overview');
  const [sliding, setSliding] = useState(false);
  const calendar = page === 'calendar';
  const moving = sliding && !reduced;
  useEffect(() => {
    if (!sliding) return;
    // A hidden frame or a change to reduced motion can cancel the transition.
    const stop = window.setTimeout(() => setSliding(false), reduced ? 0 : 400);
    return () => window.clearTimeout(stop);
  }, [page, sliding, reduced]);
  const [editor, setEditor] = useState<Editor>();
  // Wait for the actual sheet exit before laying out a refreshed grid.
  const items = editor?.snapshot ?? current;
  const settlement = useSettlement(items, String(options.statsCurrency ?? 'CNY'), !records.error);
  const releaseEditor = useCallback(() => {
    startTransition(() => setEditor((prev) => (prev?.open ? prev : undefined)));
  }, []);
  const [menu, setMenu] = useState<Menu & { placement: 'right-start' | 'bottom-end' }>();
  const openMenu = useCallback(({ anchor, item }: Menu) => {
    // At the viewport edge keep the menu aligned to the trigger's right edge.
    const available = window.innerWidth - anchor.getBoundingClientRect().right;
    setMenu({ anchor, item, placement: available >= 210 + 8 + 10 ? 'right-start' : 'bottom-end' });
  }, []);
  const [sortAnchor, setSortAnchor] = useState<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('due');
  const [chosenFilter, setFilter] = useState<string>();
  const [chosenView, setView] = useState<string>();
  const filter = chosenFilter ?? String(options.defaultFilter ?? 'all');
  const list = (chosenView ?? options.defaultView) === 'list';
  const location = useLocation();
  const navigate = useNavigate();
  const opened = useRef<string | undefined>(undefined);
  const visible = useMemo(() => {
    const word = normalize(query);
    const result = items.filter(
      (item) =>
        matchesFilter(item, filter) &&
        (!word ||
          [item.name, item.category, item.row.notes, item.row.description].some(
            (v) => v && normalize(String(v)).includes(word),
          )),
    );
    if (sort === 'name') result.sort((a, b) => compareName(a.name, b.name));
    if (sort === 'price')
      result.sort((a, b) => a.currency.localeCompare(b.currency) || b.price_minor - a.price_minor);
    return result;
  }, [items, query, filter, sort]);

  const { mutate: update, mutateAsync: updateAsync } = records.update;
  const { mutateAsync: insertAsync } = records.insert;
  const edit = useCallback((item?: Subscription) => {
    startTransition(() => setEditor((prev) => ({ key: (prev?.key ?? 0) + 1, open: true, item })));
  }, []);
  const closeEditor = useCallback(() => {
    setEditor((prev) => (prev?.open ? { ...prev, open: false, snapshot: current } : prev));
    // The host retains this page. Allow the same widget or search result to open it again.
    const params = new URLSearchParams(location.search);
    if (params.has('id')) {
      params.delete('id');
      void navigate({ search: params.toString(), hash: location.hash }, { replace: true });
    }
  }, [location, navigate, current]);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id || opened.current === location.key || !records.data) return;
    const item = current.find((item) => item.id === id);
    if (item) {
      opened.current = location.key;
      edit(item);
    }
  }, [location, current, records.data, edit]);

  const showFilter = useCallback((value: string) => {
    setQuery('');
    setFilter(value);
  }, []);
  const save = useCallback(
    async (values: Record<string, unknown>) => {
      if (editor?.item) {
        await updateAsync({ id: editor.item.id, values });
      } else {
        await insertAsync(values);
        setPage('overview');
        showFilter('all');
      }
      closeEditor();
      notify('订阅已保存');
    },
    [editor?.item, updateAsync, insertAsync, showFilter, closeEditor, notify],
  );
  async function remove(item: Subscription) {
    if (
      await confirmDialog({
        title: '删除订阅？',
        description: `将“${item.name}”移入回收站。`,
        confirmLabel: '移入回收站',
        variant: 'danger',
      })
    ) {
      records.remove.mutate(item.id, { onSuccess: () => notify('订阅已移入回收站') });
    }
  }
  const renew = useCallback(
    async (item: Subscription) => {
      const date = nextPeriod(item, today);
      if (
        await confirmDialog({
          title: '续费一个周期？',
          description: `“${item.name}”的到期日将更新为 ${shortDate(date, today)}。这里只更新订阅记录，不会扣款。`,
          confirmLabel: '确认续费',
        })
      ) {
        update(
          {
            id: item.id,
            values: {
              next_billing_date: date,
              status: 'active',
              ...(item.trial && { trial_end_date: null }),
            },
          },
          { onSuccess: () => notify('到期日已更新') },
        );
      }
    },
    [today, update, notify],
  );
  const actionItem = menu?.item;
  const canPause = actionItem && (actionItem.active || actionItem.expired);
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
      <FloatingMenu
        open={!!menu}
        anchor={menu?.anchor ?? null}
        placement={menu?.placement}
        label="管理订阅"
        onOpenChange={(open) => {
          if (!open) setMenu(undefined);
        }}
      >
        {actionItem && (
          <>
            <FloatingMenuItem onSelect={() => edit(actionItem)}>
              <Pencil />
              编辑订阅
            </FloatingMenuItem>
            {canPause && !actionItem.auto_renew && (
              <FloatingMenuItem onSelect={() => void renew(actionItem)}>
                <CalendarPlus />
                续订一个周期
              </FloatingMenuItem>
            )}
            <FloatingMenuItem
              onSelect={() =>
                records.update.mutate(
                  { id: actionItem.id, values: { status: canPause ? 'paused' : 'active' } },
                  { onSuccess: () => notify(canPause ? '订阅已暂停' : '订阅已恢复') },
                )
              }
            >
              {canPause ? <Pause /> : <Play />}
              {canPause ? '暂停订阅' : '恢复订阅'}
            </FloatingMenuItem>
            <FloatingMenuSeparator />
            <FloatingMenuItem className="sub-remove" onSelect={() => void remove(actionItem)}>
              <Trash2 />
              删除订阅
            </FloatingMenuItem>
          </>
        )}
      </FloatingMenu>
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
