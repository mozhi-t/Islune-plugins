import './widget.css';
import { Checkbox } from '@islune/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleDashed } from 'lucide-react';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import {
  number,
  text,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { dateOf, dayInZone, shiftDay } from '../desktop/task-model';
import { performTaskAction, taskRequest, type TaskFeed } from '../desktop/task-actions';
import {
  type WidgetProps,
  type WidgetSettingsProps,
  WidgetOptions,
  WidgetEmpty,
  WidgetError,
  windowDays,
  useRowLimit,
} from '@islune/official-plugin-tools/widget';
const aliases: Record<string, string> = {
  'today-events': 'today-tasks',
  'week-calendar': 'seven-day-tasks',
  'calendar.today': 'today-tasks',
  'calendar.week': 'seven-day-tasks',
  'calendar.tasks': 'today-tasks',
  'calendar.upcoming': 'upcoming-tasks',
  'calendar.progress': 'task-progress',
};

export function Widget({ widget }: WidgetProps) {
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return <TaskListWidget id={id} settings={widget.settings} />;
}

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget } = props;
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return (
    <WidgetOptions
      {...props}
      rows={!['task-count', 'today-pending', 'task-progress', 'today-progress'].includes(id)}
      days={['upcoming-tasks'].includes(id)}
    ></WidgetOptions>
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
