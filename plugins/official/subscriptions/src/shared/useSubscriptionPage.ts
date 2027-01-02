import { usePluginBack, usePluginLaunch } from '@islune/plugin-sdk/ui';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { confirmDialog, useReducedUiMotion } from '@islune/ui';
import { usePluginOptions } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/plugin-management';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { normalize } from '../apps';
import {
  compareName,
  matchesFilter,
  nextPeriod,
  pluginId,
  shortDate,
  type Subscription,
} from '../subscriptions';
import { useSubscriptions } from '../useSubscriptions';
import { useSettlement } from '../useSettlement';

type Editor = { key: number; open: boolean; item?: Subscription; snapshot?: Subscription[] };
export type Menu = { anchor: HTMLButtonElement; item: Subscription };

export const sorts = { due: '按到期日期', name: '按服务名称', price: '按价格从高到低（同币种）' };

export function useSubscriptionPage(defaultLayout: 'list' | 'cards' = 'cards') {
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
  const list = (chosenView ?? options.defaultView ?? defaultLayout) === 'list';
  usePluginBack(() => {
    if (menu) setMenu(undefined);
    else if (sortAnchor) setSortAnchor(null);
    else if (calendar) {
      setSliding(!reduced);
      setPage('overview');
    } else if (query) setQuery('');
    else return false;
    return true;
  });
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
  usePluginLaunch(({ command }) => {
    if (command === 'subscriptions.new') edit();
  });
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
  return {
    options,
    records,
    today,
    notify,
    reduced,
    page,
    setPage,
    sliding,
    setSliding,
    calendar,
    moving,
    editor,
    items,
    settlement,
    releaseEditor,
    menu,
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
    remove,
    renew,
    actionItem,
    canPause,
  };
}
export type SubscriptionState = ReturnType<typeof useSubscriptionPage>;
