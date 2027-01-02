import { useLayoutEffect, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react';
import { Button, Checkbox, Empty, I18nProvider } from '@islune/ui';
import { PhoneHeader, PhonePage } from '@islune/official-plugin-tools/phone';
import {
  Loading,
  QueryError,
} from '../../../../../packages/official-plugin-tools/src/desktop/components/QueryState';
import {
  number,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { TaskMenu } from '../desktop/TaskMenus';
import { taskRequest } from '../desktop/task-actions';
import {
  groupsOf,
  labelDate,
  priorities,
  quadrantPriorities,
  weekdayLabel,
} from '../desktop/task-model';
import { TaskNavigation, CategorySheet, TaskMeta } from '../shared/TaskControls';
import { useTasks, type TaskState } from '../shared/useTasks';
import { MobileTaskForm } from './TaskForm';
import '../shared/controls.css';
import './tasks.css';

type Props = { state: TaskState };
function TaskRow({ state, row }: Props & { row: Row }) {
  const { view, params, refresh, notify, today, edit, categories, toggleComplete, patch, act } =
    state;
  const title = text(row, 'title');
  const done = !!number(row, 'completed');
  return (
    <div
      id={'task-' + row.id}
      className={
        'task-list-row' +
        (done ? ' is-complete' : '') +
        (params.get('id') === row.id ? ' is-focused' : '')
      }
      style={
        {
          '--task-priority': 'var(--task-priority-' + number(row, 'priority') + ')',
        } as CSSProperties
      }
    >
      {view === 'trash' ? (
        <Button
          className="phone-icon"
          variant="ghost"
          aria-label={'还原 ' + title}
          onClick={() =>
            void taskRequest('restore', { id: row.id, expectedVersion: row.version })
              .then(refresh)
              .catch((error) => notify(error.message, 'error'))
          }
        >
          <RotateCcw size={17} />
        </Button>
      ) : (
        <Checkbox
          checked={done}
          aria-label={(done ? '标记未完成 ' : '完成 ') + title}
          className="task-checkbox"
          onChange={() => toggleComplete(row)}
        />
      )}
      <div className="task-list-row-body">
        {view === 'trash' ? (
          <span className="task-text">{title}</span>
        ) : (
          <button type="button" className="task-text" onClick={() => edit(row)}>
            {title}
          </button>
        )}
        <TaskMeta state={state} row={row} />
      </div>
      {view !== 'trash' && (
        <TaskMenu
          row={row}
          categories={categories}
          today={today}
          edit={(focusTags) => {
            edit(row);
            if (focusTags)
              requestAnimationFrame(() => document.getElementById('task-tags')?.focus());
          }}
          patch={(values) => void patch(row, values)}
          remove={() => void act(row, 'delete')}
        />
      )}
    </div>
  );
}

function Groups({ state, groups }: { state: TaskState; groups: ReturnType<typeof groupsOf> }) {
  return (
    <>
      {groups.map(([key, rows]) => (
        <section className="phone-task-group" key={key}>
          <h2>
            {key.startsWith('1:')
              ? labelDate(key.slice(2), state.today)
              : key.replace(/^[02]:/, '')}
            <small>{rows.length}</small>
          </h2>
          {rows.map((row) => (
            <TaskRow key={row.id} state={state} row={row} />
          ))}
        </section>
      ))}
    </>
  );
}

function TaskCalendar({ state }: Props) {
  const { view, yearMonths, weeks, days, month, date, today, openCalendarDate, setSelectedDate } =
    state;
  const entries = Array.from(days).filter(([key, list]) => key.startsWith(month) && list.length);
  const selected = days.get(date) ?? [];
  if (view === 'year')
    return (
      <div className="phone-task-year">
        {yearMonths.map((grid, i) => {
          const first = grid.flat().find((day) => day.endsWith('-01'))!;
          return (
            <button
              key={first}
              type="button"
              onClick={() => openCalendarDate(first)}
              aria-label={i + 1 + '月'}
            >
              <strong>{i + 1}月</strong>
              <span aria-hidden="true">
                {grid.flat().map((day) => (
                  <span key={day} data-count={!!days.get(day)?.length} data-today={day === today}>
                    {day.slice(0, 7) === first.slice(0, 7) ? Number(day.slice(-2)) : ''}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    );
  if (view === 'agenda')
    return entries.length ? (
      <>
        {entries.map(([key, rows]) => (
          <section key={key} className="phone-task-group">
            <h2>
              {labelDate(key, today)} · {weekdayLabel(key)}
            </h2>
            {rows.map((row) => (
              <TaskRow key={row.id} state={state} row={row} />
            ))}
          </section>
        ))}
      </>
    ) : (
      <Empty title="本月没有日程" description="选择日期后添加任务。" />
    );
  return (
    <>
      <div
        className="phone-task-calendar"
        role="group"
        aria-label={view === 'month' ? '任务月历' : '本周日期'}
      >
        {weeks[0].map((day) => (
          <span key={day}>{weekdayLabel(day).slice(-1)}</span>
        ))}
        {weeks.flat().map((day) => {
          const count = days.get(day)?.length ?? 0;
          return (
            <div key={day} data-date={day}>
              <button
                type="button"
                aria-pressed={day === date}
                aria-current={day === today ? 'date' : undefined}
                aria-label={day + '，' + count + ' 项任务'}
                data-muted={view === 'month' && !day.startsWith(month)}
                onClick={() => setSelectedDate(day)}
              >
                {Number(day.slice(-2))}
                {count > 0 && <i />}
              </button>
            </div>
          );
        })}
      </div>
      <section className="phone-task-group">
        <h2>
          {labelDate(date, today)} · {weekdayLabel(date)}
          <small>{selected.length}</small>
        </h2>
        {selected.length === 0 && <p className="phone-task-hint">当天没有任务</p>}
        {selected.map((row) => (
          <TaskRow key={row.id} state={state} row={row} />
        ))}
      </section>
    </>
  );
}

function PeriodControls({ state }: Props) {
  const { period, stepCalendar, content, setSelectedDate } = state;
  return (
    <div className="phone-task-period" role="group" aria-label={'按' + period + '切换日期'}>
      <Button
        className="phone-icon"
        variant="ghost"
        aria-label={period === '月' ? '上个月' : '上一' + period}
        onClick={() => stepCalendar(-1)}
      >
        <ChevronLeft size={19} />
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          content.current?.scrollTo({ top: 0 });
          setSelectedDate(null);
        }}
      >
        今天
      </Button>
      <Button
        className="phone-icon"
        variant="ghost"
        aria-label={period === '月' ? '下个月' : '下一' + period}
        onClick={() => stepCalendar(1)}
      >
        <ChevronRight size={19} />
      </Button>
    </div>
  );
}

function TaskFeed({ state }: Props) {
  const { feed, options, view, active, calendar, groups, today, clock, create } = state;
  if (feed.isPending) return <Loading />;
  if (feed.error) return <QueryError error={feed.error} retry={feed.refetch} />;
  if (calendar) return <TaskCalendar state={state} />;
  if (view === 'quadrants')
    return (
      <div className="phone-task-quadrants">
        {quadrantPriorities.map((priority) => {
          const rows = active.filter((row) => number(row, 'priority') === priority);
          const label = priorities[priority] + '优先级';
          return (
            <section key={priority} aria-label={label}>
              <header>
                <span className={'task-priority-dot task-priority-' + priority} />
                <h2>
                  {label}
                  <small>{rows.length}</small>
                </h2>
                <Button
                  variant="ghost"
                  className="phone-icon"
                  aria-label={'新建' + label + '任务'}
                  onClick={() => create({ priority })}
                >
                  <Plus size={18} />
                </Button>
              </header>
              {!rows.length && <p className="phone-task-hint">暂无任务</p>}
              <Groups state={state} groups={groupsOf(rows, 'all', today, clock)} />
            </section>
          );
        })}
      </div>
    );
  return (
    <>
      {view === 'trash' && (
        <p className="phone-task-hint">
          新移入的任务保留 {String(options.trashRetentionDays ?? 30)} 天，可在到期前还原。
        </p>
      )}
      {!groups.length && (
        <Empty
          title={
            view === 'completed'
              ? '还没有已完成的任务'
              : view === 'trash'
                ? '回收站是空的'
                : '这里没有待办任务'
          }
          description={
            view === 'trash' ? '已删除的任务会在这里显示' : '点击右上角加号，记下下一件事'
          }
        />
      )}
      <Groups groups={groups} state={state} />
    </>
  );
}

export default function TaskList() {
  const state = useTasks();
  const { sidebar, setSidebar, title, calendar, taskCount, view, content, create, date } = state;
  useLayoutEffect(() => {
    void content.current?.scrollTo({ top: 0 });
  }, [content, view]);
  return (
    <I18nProvider locale="zh-CN">
      <PhonePage
        className="phone-tasks"
        drawer={{
          open: sidebar,
          close: () => setSidebar(false),
          title: '任务分类导航',
          content: <TaskNavigation state={state} />,
        }}
      >
        <PhoneHeader
          title={calendar ? '任务清单' : title}
          subtitle={calendar ? title : taskCount + ' 项' + (view === 'quadrants' ? '待办' : '任务')}
          menu={{ label: '展开分类导航', expanded: sidebar, action: () => setSidebar(true) }}
        >
          {view !== 'trash' && (
            <Button
              className="phone-icon"
              variant="primary"
              aria-label="新建任务"
              onClick={() => create(calendar ? { date } : undefined)}
            >
              <Plus size={21} />
            </Button>
          )}
        </PhoneHeader>
        {calendar && <PeriodControls state={state} />}
        <main className="phone-scroll" ref={content}>
          <div className="phone-task-list" data-density={state.options.density}>
            <TaskFeed state={state} />
          </div>
        </main>
        <MobileTaskForm state={state} />
        <CategorySheet state={state} className="phone-category-form" />
      </PhonePage>
    </I18nProvider>
  );
}
