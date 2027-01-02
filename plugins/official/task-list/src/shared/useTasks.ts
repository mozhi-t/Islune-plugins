import { registerSave } from '../../../../../packages/official-plugin-tools/src/desktop/services/autosave';
import { usePluginBack } from '@islune/plugin-sdk/ui';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  db,
  number,
  settings,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  performTaskAction,
  taskListPlugin as plugin,
  taskRequest,
  undoTask,
  type TaskFeed,
} from '../desktop/task-actions';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { validateRule } from '../desktop/model';
import { type Placement } from '../desktop/TaskPlacement';
import {
  calendarTasks,
  calendarWeek,
  dateOf,
  dayInZone,
  draftOf,
  draftValues,
  groupsOf,
  isCalendarView,
  monthWeeks,
  newDraft,
  shiftDay,
  shiftMonth,
  type Draft,
  type View,
} from '../desktop/task-model';

import { usePluginOptions } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/plugin-management';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const feedKey = ['records', plugin, 'feed'];
const weekLabel = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}

const draftKey = 'draft.task_list.new';

export function useTasks() {
  const client = useQueryClient(),
    notify = useAppStore((s) => s.notify);
  const [params, setParams] = useSearchParams();
  const options = usePluginOptions('official.task-list');
  const defaultView = options.defaultView;
  const [chosenView, setView] = useState<View>();
  const view: View =
    chosenView ?? (defaultView === 'today' || defaultView === 'week' ? defaultView : 'all');
  const weekStart = options.weekStart === 'monday' ? 1 : 0;
  const [sidebar, setSidebar] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const calendarFocusDate = useRef<string | null>(null);
  const content = useRef<HTMLElement>(null);
  const previousView = useRef(view);
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  const pending = useRef(new Set<string>());
  const [category, setCategory] = useState<{ id?: string; name: string; color: string } | null>(
    null,
  );
  const [clock, setClock] = useState(Date.now());
  const accessibility = useQuery({
    queryKey: ['preferences'],
    queryFn: () => settings.get<{ reduceMotion?: boolean }>('ui.preferences'),
  });
  const systemReducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion);
  const reduce = systemReducedMotion || !!accessibility.data?.reduceMotion;
  const feed = useQuery({
    queryKey: feedKey,
    queryFn: () => taskRequest<TaskFeed>('list'),
  });
  const prefs = useQuery({
    queryKey: ['general.preferences'],
    queryFn: () => settings.get<{ timezone?: string }>('general.preferences'),
  });
  const zone = prefs.data?.timezone || 'Asia/Shanghai',
    today = dayInZone(zone, new Date(clock));
  const tasks = feed.data?.tasks ?? [],
    categories = feed.data?.categories ?? [],
    active = tasks.filter((r) => !r.deleted_at && !number(r, 'completed'));
  const completedIds = new Set(
    tasks.filter((r) => !r.deleted_at && number(r, 'completed')).map((r) => r.id),
  );
  const calendar = isCalendarView(view);
  const date = selectedDate ?? today;
  const month = date.slice(0, 7);
  const year = month.slice(0, 4);
  const yearMonths = useMemo(
    () =>
      view === 'year'
        ? Array.from({ length: 12 }, (_, index) =>
            monthWeeks(`${year}-${String(index + 1).padStart(2, '0')}`, weekStart),
          )
        : [],
    [view, year, weekStart],
  );
  const weeks = useMemo(() => {
    if (view === 'year') return yearMonths.flat();
    if (view === 'calendar-week') return [calendarWeek(date, weekStart)];
    return calendar ? monthWeeks(month, weekStart) : [];
  }, [view, calendar, date, month, yearMonths, weekStart]);
  const days = useMemo(() => calendarTasks(calendar ? tasks : [], weeks), [calendar, tasks, weeks]);
  const groups = calendar || view === 'quadrants' ? [] : groupsOf(tasks, view, today, clock);
  const taskCount =
    view === 'quadrants' ? active.length : groups.reduce((n, [, rows]) => n + rows.length, 0);
  const hasVisibleTasks =
    !feed.isPending &&
    !feed.error &&
    (calendar
      ? [...days].some(
          ([day, rows]) => rows.length > 0 && (view !== 'agenda' || day.startsWith(month)),
        )
      : taskCount > 0);
  useLayoutEffect(() => {
    const focusDate = calendarFocusDate.current;
    if (view !== 'month' || !focusDate || !days.has(focusDate) || feed.isPending || feed.error)
      return;
    calendarFocusDate.current = null;
    content.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"] button`)?.focus();
  }, [view, days, feed.isPending, feed.error]);
  useLayoutEffect(() => {
    const changed = previousView.current !== view;
    previousView.current = view;
    const pane = content.current;
    if (!changed || !hasVisibleTasks || reduce || !pane) return;

    const easing = getComputedStyle(pane).getPropertyValue('--ease-out').trim() || 'ease-out';
    const animations = Array.from(
      pane.querySelectorAll(':scope > :is(.task-groups, .task-trash-policy, .task-view-surface)'),
      (section) =>
        section.animate(
          [
            { opacity: 0.5, transform: 'translateY(14px)', filter: 'blur(4px)' },
            { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
          ],
          { duration: 240, easing },
        ),
    );
    return () => animations.forEach((animation) => animation.cancel());
  }, [view, hasVisibleTasks, reduce]);
  const refresh = () => {
    for (const key of ['records', 'search', 'plugin-widget'])
      void client.invalidateQueries({ queryKey: [key] });
  };
  useEffect(() => {
    const changed = () => {
      refresh();
      setClock(Date.now());
    };
    const timer = setInterval(() => setClock(Date.now()), 30_000);
    const key = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z' &&
        !(e.target as HTMLElement).closest(
          'input,textarea,[contenteditable="true"],[role="dialog"]',
        )
      ) {
        e.preventDefault();
        void undoTask();
      }
    };
    window.addEventListener('task-list-changed', changed);
    window.addEventListener('focus', changed);
    window.addEventListener('keydown', key);
    return () => {
      clearInterval(timer);
      window.removeEventListener('task-list-changed', changed);
      window.removeEventListener('focus', changed);
      window.removeEventListener('keydown', key);
    };
  }, []);
  const unsaved = useRef<Draft | null>(null);
  const queued = useRef(Promise.resolve());
  const enqueueDraft = (value: Draft | null) => {
    const next = queued.current.catch(() => {}).then(() => settings.set(draftKey, value));
    queued.current = next;
    return next;
  };
  useEffect(() => {
    let alive = true;
    void settings
      .get<Draft>(draftKey)
      .then((saved) => {
        if (!alive || !saved || saved.id || unsaved.current) return;
        unsaved.current = saved;
        setDraft((current) => current ?? saved);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!draft || draft.id) return;
    unsaved.current = draft;
    const persist = () => (unsaved.current === draft ? enqueueDraft(draft) : queued.current);
    const timer = setTimeout(() => void persist().catch(() => {}), 300);
    const unregister = registerSave(draftKey, persist);
    return () => {
      clearTimeout(timer);
      unregister();
    };
  }, [draft]);
  const focused = useRef<string | null>(null);
  useEffect(() => {
    const id = params.get('id');
    if (!id || focused.current === id || !feed.data) return;
    focused.current = id;
    const target = tasks.find((r) => r.id === id);
    if (target) {
      setView(target.deleted_at ? 'trash' : number(target, 'completed') ? 'completed' : 'all');
      requestAnimationFrame(() =>
        document.getElementById(`task-${target.id}`)?.scrollIntoView({ block: 'center' }),
      );
    } else notify('此任务不存在或已永久删除', 'error');
  }, [feed.data, params]);
  function navigate(v: View) {
    if (isCalendarView(v) && !calendar) setSelectedDate(null);
    if (isCalendarView(v) && view !== v) content.current?.scrollTo({ top: 0 });
    setView(v);
    setSidebar(false);
    if (params.has('id') || params.has('date')) setParams({});
  }
  usePluginBack(() => {
    if (open) {
      if (!busy) setOpen(false);
    } else if (category) {
      if (!busy) setCategory(null);
    } else if (sidebar) setSidebar(false);
    else if (chosenView && chosenView !== (defaultView || 'all')) {
      setView(undefined);
      setSelectedDate(null);
      setParams({});
    } else return false;
    return true;
  });
  function openCalendarDate(day: string) {
    calendarFocusDate.current = day;
    setSelectedDate(day);
    navigate('month');
  }
  function stepCalendar(direction: number) {
    content.current?.scrollTo({ top: 0 });
    if (view === 'calendar-week') setSelectedDate(shiftDay(weeks[0][0], direction * 7));
    else setSelectedDate(`${shiftMonth(month, direction * (view === 'year' ? 12 : 1))}-01`);
  }
  const weekTitle =
    view === 'calendar-week'
      ? weekLabel.formatRange(
          new Date(`${weeks[0][0]}T12:00:00Z`),
          new Date(`${weeks[0][6]}T12:00:00Z`),
        )
      : '';
  const period = view === 'year' ? '年' : view === 'calendar-week' ? '周' : '月';
  const title = calendar
    ? view === 'year'
      ? `${year}年`
      : weekTitle || `${year}年${Number(month.slice(5))}月`
    : view === 'quadrants'
      ? '四象限'
      : view === 'all'
        ? '所有任务'
        : view === 'today'
          ? '今天任务'
          : view === 'week'
            ? '近7天任务'
            : view === 'completed'
              ? '已完成'
              : view === 'trash'
                ? '回收站'
                : String(categories.find((r) => r.id === view.slice(9))?.name || '未分类');
  function edit(row: Row) {
    setDraft(
      draftOf(
        row,
        feed.data?.series.find((s) => s.id === row.series_id),
      ),
    );
    setFailure('');
    setOpen(true);
  }
  function create(context?: Partial<Pick<Draft, 'date' | 'priority'>>) {
    if (context || !draft || draft.id) {
      const base = unsaved.current ?? {
        ...newDraft(zone, view.startsWith('category:') ? view.slice(9) : ''),
        priority: Number(options.defaultPriority ?? 0) as Draft['priority'],
        notify: options.defaultNotify === true,
        offsets: [Number(options.defaultLead ?? 0)],
      };
      setDraft({ ...base, ...context });
    }
    setFailure('');
    setOpen(true);
  }
  async function changeTask(
    row: Row,
    operation: 'save' | 'complete',
    payload: Record<string, unknown>,
  ) {
    if (pending.current.has(row.id)) return false;
    pending.current.add(row.id);
    try {
      const updated = await taskRequest(operation, {
        id: row.id,
        expectedVersion: row.version,
        ...payload,
      });
      await client.cancelQueries({ queryKey: feedKey });
      client.setQueryData<TaskFeed>(feedKey, (old) =>
        old
          ? {
              ...old,
              tasks: old.tasks.map((task) =>
                task.id === updated.id && number(task, 'version') <= number(updated, 'version')
                  ? updated
                  : task,
              ),
            }
          : old,
      );
      return true;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    } finally {
      pending.current.delete(row.id);
      refresh();
    }
  }
  const patch = (row: Row, values: Record<string, unknown>) => changeTask(row, 'save', { values });
  function toggleComplete(row: Row) {
    if (number(row, 'completed')) void changeTask(row, 'complete', { completed: false });
    else void act(row, 'complete');
  }
  function move(row: Row, target: Placement) {
    if (row.deleted_at || number(row, 'completed')) return;
    if ('date' in target) {
      if (dateOf(row) !== target.date) void patch(row, { due_date: target.date });
    } else if (number(row, 'priority') !== target.priority) {
      void patch(row, { priority: target.priority });
    }
  }
  async function act(row: Row, kind: 'complete' | 'delete') {
    if (pending.current.has(row.id)) return;
    pending.current.add(row.id);
    await client.cancelQueries({ queryKey: feedKey });
    client.setQueryData<TaskFeed>(feedKey, (old) =>
      old
        ? {
            ...old,
            tasks: old.tasks.map((t) =>
              t.id === row.id
                ? {
                    ...t,
                    ...(kind === 'complete'
                      ? { completed: 1 }
                      : { deleted_at: new Date().toISOString() }),
                  }
                : t,
            ),
          }
        : old,
    );
    try {
      await performTaskAction(row, kind);
    } catch (e) {
      client.setQueryData<TaskFeed>(feedKey, (old) =>
        old ? { ...old, tasks: old.tasks.map((t) => (t.id === row.id ? row : t)) } : old,
      );
      notify((e as Error).message, 'error');
    } finally {
      pending.current.delete(row.id);
      refresh();
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft || busy) return;
    setBusy(true);
    setFailure('');
    try {
      if (!draft.title.trim()) throw new Error('请填写任务描述');
      if ((draft.notify || (draft.repeat && !draft.seriesId)) && !draft.date)
        throw new Error('开启通知或重复前请先设置日期');
      if (draft.notify && !draft.offsets.length) throw new Error('请选择至少一个提醒时间');
      if (draft.repeat && !draft.seriesId) validateRule(draft.rule);
      await taskRequest('save', {
        id: draft.id,
        expectedVersion: draft.version,
        values: draftValues(draft),
        repeatRule: draft.repeat && !draft.seriesId ? draft.rule : undefined,
      });
      setOpen(false);
      setDraft(null);
      if (!draft.id) {
        unsaved.current = null;
        void enqueueDraft(null).catch(() => {});
      }
      refresh();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function seriesAction(stop: boolean) {
    if (!draft?.seriesId) return;
    setBusy(true);
    setFailure('');
    try {
      await taskRequest(stop ? 'stopSeries' : 'updateSeries', {
        id: draft.seriesId,
        after: draft.occurrence,
        values: draftValues(draft),
        repeatRule: draft.rule,
      });
      setOpen(false);
      setDraft(null);
      refresh();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveCategory(e: FormEvent) {
    e.preventDefault();
    if (!category?.name.trim()) return;
    setBusy(true);
    setFailure('');
    try {
      const v = { name: category.name.trim(), color: category.color };
      if (category.id) await db.update(plugin, 'categories', category.id, v);
      else await db.insert(plugin, 'categories', v);
      setCategory(null);
      refresh();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return {
    params,
    options,
    view,
    setView,
    weekStart,
    sidebar,
    setSidebar,
    setSelectedDate,
    content,
    open,
    setOpen,
    draft,
    setDraft,
    busy,
    failure,
    setFailure,
    category,
    setCategory,
    clock,
    reduce,
    feed,
    today,
    tasks,
    categories,
    active,
    completedIds,
    calendar,
    date,
    month,
    yearMonths,
    weeks,
    days,
    groups,
    taskCount,
    refresh,
    navigate,
    openCalendarDate,
    stepCalendar,
    period,
    title,
    edit,
    create,
    patch,
    toggleComplete,
    move,
    act,
    save,
    seriesAction,
    saveCategory,
    notify,
  };
}

export type TaskState = ReturnType<typeof useTasks>;
