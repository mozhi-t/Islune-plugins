import './widget-views.css';
import { Checkbox, Select, Textarea } from '@islune/ui';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import {
  CalendarDays,
  ChartColumn,
  CheckCheck,
  CircleCheck,
  CircleDashed,
  ChevronRight,
  Clock3,
  FileText,
  Lightbulb,
  ListTodo,
  Plus,
  RefreshCw,
  Shapes,
  Star,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button, Field, Input } from '@islune/ui';
import { NumberStepper } from '../../components/NumberStepper';
import { useRecords } from '../../hooks/useRecords';
import { useAppStore } from '../../stores/app';
import { call, number, text, type Row } from '../../services/core';
import {
  dateOf,
  dayInZone,
  shiftDay,
} from '../../../../../../plugins/official/task-list/src/desktop/task-model';
import { performTaskAction, taskRequest, type TaskFeed } from '../../../../../../plugins/official/task-list/src/desktop/task-actions';
import {
  actualSpend,
  billingDates,
  expectedSpend,
  formatMinor,
  monthlyCost,
  type Payment,
  type Service,
} from '../../../../../../plugins/official/subscriptions/src/desktop/calculations';
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';

declare const __ISLUNE_BUILD_PLUGIN_ID__: string;

export interface OfficialWidgetInstance {
  widgetId: string;
  pluginId: string;
  settings: Record<string, unknown>;
}
export interface OfficialWidgetDefinition {
  id: string;
  pluginId: string;
  title: string;
  description: string;
  icon: LucideIcon;
  w: number;
  h: number;
}
const define = (
  pluginId: string,
  entries: [string, string, string, LucideIcon, number?][],
): OfficialWidgetDefinition[] =>
  entries.map(([id, title, description, icon, h]) => ({
    id,
    pluginId,
    title,
    description,
    icon,
    w: 4,
    h: h ?? 5,
  }));
export const officialWidgetDefinitions: OfficialWidgetDefinition[] = [
  ...define('official.notes', [
    ['recent-notes', '最近笔记', '继续最近的一段思考', FileText],
    ['favorite-notes', '收藏笔记', '让常用内容触手可及', Star],
    ['quick-note', '快速新建笔记', '直接在主页写下并保存', Plus, 6],
    ['note-preview', '笔记预览', '指定一篇笔记展示正文摘要', FileText, 6],
  ]),
  ...define('official.task-list', [
    ['seven-day-tasks', '近7天任务', '未来七天的任务清单', ListTodo, 6],
    ['today-tasks', '今日待办', '完成今天到期的任务', ListTodo, 6],
    ['upcoming-tasks', '即将截止任务', '为将到的截止日期留出时间', Clock3],
    ['task-count', '任务总数', '全部有效任务', ListTodo],
    ['today-pending', '今日未完成', '今天到期的未完成任务', Clock3],
    ['task-progress', '任务进度', '查看所有任务的完成比例', CheckCheck],
    ['today-progress', '今日任务进度', '查看今天到期任务的完成比例', CheckCheck],
  ]),
  ...define('official.fragments', [
    ['quick-fragment', '快速记录', '留住一闪而过的念头', Plus, 5],
    ['recent-fragments', '最近碎片', '最近收集的灵感与片段', Lightbulb],
    ['note-count', '笔记总数', '已经记录的碎片笔记', Lightbulb, 4],
    ['random-fragment', '随机回顾', '让旧想法带来新的连接', RefreshCw],
  ]),
  ...define('official.subscriptions', [
    ['monthly-cost', '月度费用', '分别查看实际、预计与等效月均成本', Wallet, 6],
    ['upcoming-bills', '即将扣费', '按真实周期列出接下来的扣费', Clock3, 6],
    ['expiring-services', '即将到期', '关注试用结束与取消截止日期', Clock3],
    ['subscription-count', '订阅数量', '有效、试用与暂停状态一目了然', Wallet, 4],
    ['category-expenses', '分类开销', '按币种查看分类月均成本', ChartColumn, 6],
  ]),
  ...define('official.whiteboard', [
    ['recent-boards', '最近白板', '接着上次的画布继续', Shapes],
    ['favorite-boards', '收藏白板', '把重要的画布放在眼前', Star],
    ['board-preview', '白板预览', '在主页查看指定白板的实际画布', Shapes, 7],
  ]),
];
const aliases: Record<string, string> = {
  'today-events': 'today-tasks',
  'week-calendar': 'seven-day-tasks',
  'notes.recent': 'recent-notes',
  'notes.favorites': 'favorite-notes',
  'notes.quick': 'quick-note',
  'notes.preview': 'note-preview',
  'calendar.today': 'today-tasks',
  'calendar.week': 'seven-day-tasks',
  'calendar.tasks': 'today-tasks',
  'calendar.upcoming': 'upcoming-tasks',
  'calendar.progress': 'task-progress',
  'quick-idea': 'quick-fragment',
  'recent-ideas': 'recent-fragments',
  'inbox-count': 'note-count',
  'random-idea': 'random-fragment',
  'ideas.recent': 'recent-fragments',
  'ideas.quick': 'quick-fragment',
  'ideas.inbox': 'note-count',
  'ideas.random': 'random-fragment',
  'fragments.recent': 'recent-fragments',
  'fragments.quick': 'quick-fragment',
  'fragments.inbox': 'note-count',
  'fragments.random': 'random-fragment',
  'subscriptions.cost': 'monthly-cost',
  'subscriptions.upcoming': 'upcoming-bills',
  'subscriptions.expiring': 'expiring-services',
  'subscriptions.count': 'subscription-count',
  'subscriptions.categories': 'category-expenses',
  'whiteboard.recent': 'recent-boards',
  'whiteboard.favorites': 'favorite-boards',
  'whiteboard.preview': 'board-preview',
};
export const canonicalOfficialWidgetId = (id: string) => aliases[id] ?? id;
const limit = (settings: Record<string, unknown>, fallback = 4) =>
  Math.min(12, Math.max(1, Math.round(Number(settings.limit) || fallback)));
const windowDays = (settings: Record<string, unknown>) =>
  Math.min(90, Math.max(1, Math.round(Number(settings.days) || 14)));
const route = (plugin: string) =>
  plugin === 'official.subscriptions' ? '/subscriptions' : `/${plugin.split('.').at(-1)}`;
const sourceLink = (plugin: string, id: string) => `${route(plugin)}?id=${encodeURIComponent(id)}`;

function WidgetEmpty({ children, to }: { children: ReactNode; to: string }) {
  return (
    <Link to={to} className="widget-quiet">
      <span aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span>{children}</span>
      <ChevronRight size={14} aria-hidden />
    </Link>
  );
}
// The compact view links to the full list. Avoid cutting a row in half when a tile shrinks.
function useRowLimit(settings: Record<string, unknown>, height: number, fallback = 4) {
  const [viewport, setViewport] = useState(() => window.innerHeight);
  useEffect(() => {
    const resize = () => setViewport(window.innerHeight);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return Math.min(
    limit(settings, fallback),
    Math.max(1, Math.floor((viewport - 12) / (viewport > 145 && height <= 34 ? 35 : height))),
  );
}
function WidgetError({ error, retry }: { error: Error; retry: () => unknown }) {
  return (
    <div className="widget-empty" role="alert">
      <p>{error.message}</p>
      <Button onClick={() => retry()}>重试</Button>
    </div>
  );
}
function RecordList({
  rows,
  pluginId,
  subtitle,
}: {
  rows: Row[];
  pluginId: string;
  subtitle?: (row: Row) => string;
}) {
  return (
    <div className="page-stack" data-board={pluginId === 'official.whiteboard'}>
      {rows.map((row, index) => (
        <Link
          key={row.id}
          className="page-slip"
          title={text(row, 'title') || text(row, 'name')}
          to={sourceLink(pluginId, row.id)}
          style={{ animationDelay: index * 42 + 'ms' }}
        >
          {pluginId === 'official.whiteboard' ? <Shapes size={17} /> : <FileText size={16} />}
          <span>
            {text(row, 'title') ||
              text(row, 'name') ||
              text(row, 'content').slice(0, 40) ||
              '未命名'}
          </span>
          <small>
            {subtitle
              ? subtitle(row).split(' · ')[0]
              : text(row, 'updated_at').slice(5, 10).replace('-', '/')}
          </small>
        </Link>
      ))}
    </div>
  );
}
function useCount(pluginId: string, table: string, where: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ['records', pluginId, table, 'count', where],
    queryFn: () =>
      call<{ count: number }>('database_request', {
        pluginId,
        operation: 'count',
        payload: { table, where },
      }),
  });
}

export function OfficialWidget({ widget }: { widget: OfficialWidgetInstance }) {
  const id = canonicalOfficialWidgetId(widget.widgetId);
  const definition = officialWidgetDefinitions.find(
    (item) => item.id === id && item.pluginId === widget.pluginId,
  );
  if (!definition) return <WidgetEmpty to="/plugins">此官方小组件尚未注册</WidgetEmpty>;
  if (__ISLUNE_BUILD_PLUGIN_ID__ === 'official.notes')
    return <NotesWidget id={id} settings={widget.settings} />;
  if (__ISLUNE_BUILD_PLUGIN_ID__ === 'official.task-list')
    return <TaskListWidget id={id} settings={widget.settings} />;
  if (__ISLUNE_BUILD_PLUGIN_ID__ === 'official.fragments')
    return <FragmentsWidget id={id} settings={widget.settings} />;
  if (__ISLUNE_BUILD_PLUGIN_ID__ === 'official.subscriptions')
    return <SubscriptionsWidget id={id} settings={widget.settings} />;
  if (__ISLUNE_BUILD_PLUGIN_ID__ === 'official.whiteboard')
    return <WhiteboardWidget id={id} settings={widget.settings} />;
  return null;
}

function NotesWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 32);
  const records = useRecords('official.notes', 'documents', {
    orderBy: 'updated_at',
    descending: true,
    ...(id === 'favorite-notes'
      ? { where: { favorite: 1 } }
      : id === 'note-preview' && settings.resourceId
        ? { where: { id: settings.resourceId } }
        : {}),
  });
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState('');
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (id === 'quick-note') {
    async function submit(event: FormEvent) {
      event.preventDefault();
      const plain = content.trim();
      if (!plain) return;
      try {
        const row = await records.insert.mutateAsync({
          title: plain.split('\n')[0].slice(0, 80),
          content: {
            type: 'doc',
            content: plain.split('\n').map((line) => ({
              type: 'paragraph',
              ...(line ? { content: [{ type: 'text', text: line }] } : {}),
            })),
          },
          plain_text: plain,
        });
        setContent('');
        setSaved(row.id);
      } catch {
        /* hook displays the storage error */
      }
    }
    return (
      <form className="quick-capture" onSubmit={(event) => void submit(event)}>
        <Textarea
          className="input"
          style={{ resize: 'vertical', minHeight: 92, width: '100%', fontSize: 12 }}
          aria-label="快速笔记内容"
          placeholder="此刻，想记录什么？"
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setSaved('');
          }}
        />
        <div className="capture-actions">
          {saved ? (
            <Link
              to={`/notes?id=${encodeURIComponent(saved)}`}
              style={{ fontSize: 10, color: 'var(--muted)' }}
            >
              已保存 · 打开笔记
            </Link>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            variant="primary"
            busy={records.insert.isPending}
            disabled={!content.trim()}
          >
            <Plus size={12} /> 保存
          </Button>
        </div>
      </form>
    );
  }
  if (records.isPending) return <div className="widget-empty">正在读取笔记…</div>;
  if (!records.rows.length)
    return (
      <WidgetEmpty to="/notes">
        {id === 'note-preview' && settings.resourceId
          ? '所选笔记已删除或不可用'
          : '还没有符合条件的笔记'}
      </WidgetEmpty>
    );
  if (id === 'note-preview') {
    const row = records.rows[0];
    return (
      <Link className="excerpt" to={`/notes?id=${encodeURIComponent(row.id)}`}>
        <strong>{text(row, 'title') || '未命名笔记'}</strong>
        <span>{text(row, 'plain_text') || '这篇笔记还没有正文'}</span>
      </Link>
    );
  }
  return (
    <>
      <RecordList rows={records.rows.slice(0, capacity)} pluginId="official.notes" />
    </>
  );
}

function TaskListWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 27, 6);
  const client = useQueryClient();
  const notify = useAppStore((state) => state.notify);
  const [completing, setCompleting] = useState<string | null>(null);
  const records = useQuery({
    queryKey: ['records', 'official.task-list', 'feed'],
    queryFn: () => taskRequest<TaskFeed>('list'),
  });
  const [today, setToday] = useState(() => dayInZone('Asia/Shanghai'));
  useEffect(() => {
    const tick = window.setInterval(() => setToday(dayInZone('Asia/Shanghai')), 60000);
    const refresh = () => void records.refetch();
    window.addEventListener('task-list-changed', refresh);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('task-list-changed', refresh);
    };
  }, [records.refetch]);
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (records.isPending) return <div className="widget-empty">正在读取任务…</div>;
  const tasks = records.data.tasks.filter((row) => !row.deleted_at);
  const count = tasks.length;
  const pending = tasks.filter((row) => !number(row, 'completed'));
  const completed = count - pending.length;
  if (id === 'task-count' || id === 'today-pending') {
    const total = id === 'task-count';
    return (
      <Link className="task-widget-count" to="/task-list">
        <b>{total ? count : pending.filter((row) => dateOf(row) === today).length}</b>
        <span>{total ? '已完成 ' + completed + ' 项' : '项待办'}</span>
      </Link>
    );
  }
  if (id === 'task-progress' || id === 'today-progress') {
    const scope = id === 'today-progress' ? tasks.filter((row) => dateOf(row) === today) : tasks;
    const done = scope.filter((row) => number(row, 'completed')).length;
    const remaining = scope.length - done;
    const progress = scope.length ? Math.round((100 * done) / scope.length) : 0;
    return (
      <Link to="/task-list" className="completion-card task-completion">
        <span
          className="completion-dial"
          role="progressbar"
          aria-label={id === 'today-progress' ? '今日任务进度' : '任务进度'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <svg viewBox="0 0 48 48" aria-hidden fill="none" stroke="currentColor" strokeWidth="4">
            <circle cx="24" cy="24" r="21" />
            <circle
              cx="24"
              cy="24"
              r="21"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - progress}
              strokeLinecap={progress ? 'round' : 'butt'}
            />
          </svg>
          <strong>
            {progress}
            <small>%</small>
          </strong>
        </span>
        <span className="completion-totals task-totals" data-long={scope.length > 99}>
          <span>
            <CircleCheck aria-hidden />
            已完成 <b>{done}</b>
          </span>
          <span>
            <CircleDashed aria-hidden />
            未完成 <b>{remaining}</b>
          </span>
        </span>
      </Link>
    );
  }
  const end = shiftDay(
    today,
    id === 'today-tasks' ? 0 : id === 'seven-day-tasks' ? 6 : windowDays(settings),
  );
  const rows = pending
    .filter((row) => dateOf(row) >= today && dateOf(row) <= end)
    .sort(
      (a, b) =>
        dateOf(a).localeCompare(dateOf(b)) ||
        (number(a, 'priority') || 4) - (number(b, 'priority') || 4) ||
        text(a, 'due_time').localeCompare(text(b, 'due_time')),
    );
  if (!rows.length)
    return (
      <WidgetEmpty to="/task-list">
        {id === 'today-tasks' ? '今天没有到期的待办' : '暂时没有即将到期的任务'}
      </WidgetEmpty>
    );
  return (
    <div className="agenda">
      <Link to="/task-list" className="agenda-total">
        <b>{rows.length}</b>
        <span>项待办</span>
      </Link>
      <div className="agenda-lines">
        {rows.slice(0, capacity).map((row, index) => (
          <div className="agenda-entry" key={row.id} style={{ animationDelay: index * 45 + 'ms' }}>
            <Checkbox
              aria-label={`完成 ${text(row, 'title')}`}
              className="agenda-check"
              checked={false}
              disabled={completing === row.id}
              onChange={() => {
                setCompleting(row.id);
                void performTaskAction(row, 'complete')
                  .then(() => client.invalidateQueries({ queryKey: ['records'] }))
                  .catch((error) => notify((error as Error).message, 'error'))
                  .finally(() => setCompleting(null));
              }}
            />
            <Link className="agenda-text" to={`/task-list?id=${encodeURIComponent(row.id)}`}>
              <i
                className="agenda-priority"
                data-priority={number(row, 'priority')}
                aria-label={
                  ['无优先级', '高优先级', '中优先级', '低优先级'][number(row, 'priority')]
                }
              />
              <span title={text(row, 'title')}>{text(row, 'title')}</span>
              <small>
                {id === 'today-tasks'
                  ? text(row, 'due_time') || '全天'
                  : dateOf(row).slice(5) + ' ' + text(row, 'due_time')}
              </small>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

function FragmentsWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 43, 3);
  const records = useRecords('official.fragments', 'items', {
    orderBy: 'updated_at',
    descending: true,
  });
  const count = useCount('official.fragments', 'items');
  const [content, setContent] = useState('');
  const [random, setRandom] = useState(() => Math.floor(Math.random() * 1000000));
  const [saved, setSaved] = useState('');
  if (records.error || (id === 'note-count' && count.error))
    return (
      <WidgetError
        error={(records.error || count.error)!}
        retry={() => {
          void records.refetch();
          void count.refetch();
        }}
      />
    );
  if (id === 'quick-fragment') {
    async function submit(event: FormEvent) {
      event.preventDefault();
      if (!content.trim()) return;
      try {
        const row = await records.insert.mutateAsync({
          content: content.trim(),
          title: content.trim().split('\n')[0].slice(0, 80),
          status: 'inbox',
        });
        setSaved(row.id);
        setContent('');
      } catch {
        /* mutation reports the failure */
      }
    }
    return (
      <form className="quick-capture" onSubmit={(event) => void submit(event)}>
        <Textarea
          className="input"
          aria-label="快速记录"
          placeholder="记下此刻的想法。"

          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setSaved('');
          }}
        />
        <div className="capture-actions">
          {saved ? (
            <Link
              style={{ fontSize: 10, color: 'var(--muted)' }}
              to={`/fragments?id=${encodeURIComponent(saved)}`}
            >
              已收集 · 查看
            </Link>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            variant="primary"
            busy={records.insert.isPending}
            disabled={!content.trim()}
          >
            记录笔记
          </Button>
        </div>
      </form>
    );
  }
  if (id === 'note-count')
    return (
      <Link to="/fragments" className="simple-count">
        <b className="widget-figure">{count.isPending ? '…' : (count.data?.count ?? 0)}</b>
        <span>条灵感</span>
      </Link>
    );
  if (records.isPending) return <div className="widget-empty">正在读取想法…</div>;
  const rows = records.rows;
  if (!rows.length) return <WidgetEmpty to="/fragments">还没有可回顾的想法</WidgetEmpty>;
  if (id === 'random-fragment') {
    const row = rows[random % rows.length];
    return (
      <>
        <Link to={`/fragments?id=${encodeURIComponent(row.id)}`}>
          <div className="idea-preview" style={{ whiteSpace: 'pre-wrap' }}>
            {text(row, 'content').slice(0, 500)}
          </div>
          <small className="muted" style={{ fontSize: 10 }}>
            {text(row, 'created_at').slice(0, 10)}
          </small>
        </Link>
        <Button
          style={{ marginTop: 12 }}
          onClick={() =>
            setRandom(
              (value) => value + 1 + Math.floor(Math.random() * Math.max(1, rows.length - 1)),
            )
          }
        >
          <RefreshCw size={12} /> 换一个
        </Button>
      </>
    );
  }
  return (
    <div className="thought-stack">
      {rows.slice(0, capacity).map((row, index) => (
        <Link
          key={row.id}
          to={`/fragments?id=${encodeURIComponent(row.id)}`}
          style={{ animationDelay: index * 45 + 'ms' }}
        >
          <i aria-hidden />
          <span>{text(row, 'content').slice(0, 160)}</span>
        </Link>
      ))}
    </div>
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
  const active = useCount('official.subscriptions', 'services', { status: 'active' });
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
                本月实际<strong>{formatMinor(actual[currency] || 0, currency)}</strong>
              </span>
              <span>
                预计支出<strong>{formatMinor(expected[currency] || 0, currency)}</strong>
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
        .map(([name, items]) => ({ name, amount: monthlyCost(items)[currency] || 0 }))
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

function WhiteboardWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 34);
  const records = useRecords('official.whiteboard', 'boards', {
    orderBy: 'updated_at',
    descending: true,
    ...(id === 'favorite-boards'
      ? { where: { favorite: 1 } }
      : id === 'board-preview' && settings.resourceId
        ? { where: { id: settings.resourceId } }
        : {}),
  });
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (records.isPending) return <div className="widget-empty">正在读取白板…</div>;
  if (!records.rows.length)
    return (
      <WidgetEmpty to="/whiteboard">
        {id === 'board-preview' && settings.resourceId
          ? '所选白板已删除或不可用'
          : '还没有符合条件的白板'}
      </WidgetEmpty>
    );
  if (id === 'board-preview') return <BoardPreview board={records.rows[0]} />;
  return (
    <>
      <RecordList
        rows={records.rows.slice(0, capacity)}
        pluginId="official.whiteboard"
        subtitle={(row) =>
          `${Array.isArray(row.elements) ? row.elements.filter((element) => !(element as { isDeleted?: boolean }).isDeleted).length : 0} 个元素 · ${text(row, 'updated_at').slice(0, 10)}`
        }
      />
    </>
  );
}

function BoardPreview({ board }: { board: Row }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    setImage('');
    setError('');
    async function render() {
      const elements = (Array.isArray(board.elements) ? board.elements : []) as ExcalidrawElement[];
      if (!elements.some((element) => !element.isDeleted)) return;
      const stored =
        board.files && typeof board.files === 'object'
          ? (board.files as Record<string, Record<string, unknown>>)
          : {};
      const files: BinaryFiles = {};
      for (const [id, file] of Object.entries(stored)) {
        if (typeof file.attachmentId === 'string') {
          const attachment = await call<{ dataUrl: string }>('service_request', {
            pluginId: 'official.whiteboard',
            operation: 'attachments.read',
            payload: { id: file.attachmentId },
          });
          files[id] = { ...file, dataURL: attachment.dataUrl } as BinaryFiles[string];
        } else if (typeof file.dataURL === 'string')
          files[id] = file as unknown as BinaryFiles[string];
      }
      Object.assign(window, { EXCALIDRAW_ASSET_PATH: '/excalidraw/' });
      const { exportToSvg } = await import('@excalidraw/excalidraw');
      const svg = await exportToSvg({
        elements,
        appState: { ...((board.app_state as Partial<AppState>) ?? {}), exportBackground: true },
        files,
      });
      objectUrl = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
      );
      if (!cancelled) setImage(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }
    void render().catch((failure) => {
      if (!cancelled) setError((failure as Error).message);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [board.id, board.version]);
  return (
    <Link
      to={`/whiteboard?id=${encodeURIComponent(board.id)}`}
      style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <strong style={{ fontSize: 12 }}>{text(board, 'title', '未命名白板')}</strong>
      {image ? (
        <img
          src={image}
          alt={`${text(board, 'title')}画布预览`}
          style={{
            width: '100%',
            flex: 1,
            minHeight: 80,
            maxHeight: 240,
            objectFit: 'contain',
            marginTop: 12,
            borderRadius: 'var(--radius)',
          }}
        />
      ) : (
        <div className="widget-empty" style={{ minHeight: 90 }}>
          {error ||
            (Array.isArray(board.elements) && board.elements.length
              ? '正在生成实际画布预览…'
              : '这张白板还是空白')}
        </div>
      )}
      <small style={{ fontSize: 10, marginTop: 7, color: 'var(--muted)' }}>
        打开白板 <ChevronRight size={10} />
      </small>
    </Link>
  );
}

export function OfficialWidgetSettings({
  widget,
  onChange,
}: {
  widget: OfficialWidgetInstance;
  onChange: (settings: Record<string, unknown>) => void;
}) {
  const id = canonicalOfficialWidgetId(widget.widgetId);
  const table =
    widget.pluginId === 'official.notes'
      ? 'documents'
      : widget.pluginId === 'official.whiteboard'
        ? 'boards'
        : widget.pluginId === 'official.subscriptions'
          ? 'services'
          : widget.pluginId === 'official.task-list'
            ? 'tasks'
            : 'items';
  const records = useRecords(widget.pluginId, table);
  const settings = widget.settings;
  const update = (key: string, value: unknown) => onChange({ ...settings, [key]: value });
  const preview = id === 'note-preview' || id === 'board-preview';
  const currencies = [...new Set(records.rows.map((row) => text(row, 'currency')).filter(Boolean))];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Field label="自定义标题">
        <Input
          value={String(settings.title || '')}
          placeholder="使用默认标题"
          onChange={(event) => update('title', event.target.value)}
        />
      </Field>
      {preview && (
        <Field label={id === 'note-preview' ? '选择笔记' : '选择白板'}>
          <Select
            className="input"
            value={String(settings.resourceId || '')}
            onChange={(event) => update('resourceId', event.target.value)}
          >
            <option value="">最近更新的内容</option>
            {records.rows.map((row) => (
              <option key={row.id} value={row.id}>
                {text(row, 'title', '未命名')}
              </option>
            ))}
          </Select>
          {records.error && <small role="alert">{records.error.message}</small>}
        </Field>
      )}
      {![
        'quick-note',
        'quick-fragment',
        'task-count',
        'today-pending',
        'task-progress',
        'today-progress',
        'note-count',
        'subscription-count',
        'random-fragment',
        'note-preview',
        'board-preview',
        'monthly-cost',
      ].includes(id) && (
        <NumberStepper
          label="显示条目"
          minValue={1}
          maxValue={12}
          value={limit(settings)}
          onChange={(value) => {
            if (Number.isInteger(value)) update('limit', value);
          }}
        />
      )}
      {['upcoming-tasks', 'upcoming-bills', 'expiring-services'].includes(id) && (
        <NumberStepper
          label="未来天数"
          minValue={1}
          maxValue={90}
          value={windowDays(settings)}
          onChange={(value) => {
            if (Number.isInteger(value)) update('days', value);
          }}
        />
      )}
      {widget.pluginId === 'official.subscriptions' && id !== 'subscription-count' && (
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
    </div>
  );
}
