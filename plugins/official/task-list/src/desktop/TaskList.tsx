import { useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { AnimatePresence, motion, useIsPresent, type Variants } from 'motion/react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Menu,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  AnimatedPageHeading,
  Button,
  Checkbox,
  Empty,
  I18nProvider,
  Input,
  Sheet,
} from '@islune/ui';
import {
  Loading,
  QueryError,
} from '../../../../../packages/official-plugin-tools/src/desktop/components/QueryState';
import {
  number,
  text,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { taskRequest } from './task-actions';
import { TaskForm } from './TaskForm';
import { TaskMenu } from './TaskMenus';
import { TaskMonth } from './TaskMonth';
import { TaskAgenda, TaskWeek, TaskYear } from './TaskCalendarViews';
import { TaskDropZone, TaskPlacement, TaskPriorityGrip } from './TaskPlacement';
import { groupsOf, labelDate, priorities, quadrantPriorities } from './task-model';
import './task-list.css';

import { useTasks } from '../shared/useTasks';
import { TaskNavigation, TaskMeta, CategorySheet } from '../shared/TaskControls';
const easeOut = [0.23, 1, 0.32, 1] as const;
const easeInOut = [0.77, 0, 0.175, 1] as const;
const exitDuration = 0.18;
const fadeOut = { opacity: 0, transition: { duration: exitDuration, ease: easeOut } };
const reducedFadeOut = { opacity: 0, transition: { duration: 0.12, ease: easeOut } };
const rowTransition = { layout: { duration: 0.19, ease: easeInOut } };
function TaskPresenceRow(props: ComponentProps<typeof motion.div>) {
  const present = useIsPresent();
  return <motion.div {...props} id={present ? props.id : undefined} inert={!present} />;
}

export default function TaskList() {
  const state = useTasks();
  const {
    params,
    options,
    view,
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
    clock,
    reduce,
    feed,
    today,
    categories,
    active,
    completedIds,
    calendar,
    month,
    yearMonths,
    weeks,
    days,
    groups,
    taskCount,
    refresh,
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
    notify,
  } = state;
  const [editing, setEditing] = useState<string | null>(null),
    [inline, setInline] = useState('');
  const cancelled = useRef(false);
  function renderGroups(groups: ReturnType<typeof groupsOf>, draggable = false) {
    const GroupHeading = draggable ? motion.h3 : motion.h2;
    return (
      <AnimatePresence key={view} initial={false} custom={completedIds}>
        {groups.flatMap(([key, rows]) => [
          <GroupHeading
            layout={reduce ? false : 'position'}
            key={`group:${key}`}
            className="task-group-heading"
            animate={{ opacity: 1 }}
            exit={reduce ? reducedFadeOut : fadeOut}
            transition={rowTransition}
          >
            <ChevronDown size={13} />
            {key.startsWith('1:') ? labelDate(key.slice(2), today) : key.replace(/^[02]:/, '')}
            <small>{rows.length}</small>
          </GroupHeading>,
          ...rows.map((row) => (
            <TaskPresenceRow
              layout={reduce ? false : 'position'}
              key={row.id}
              id={`task-${row.id}`}
              className={`task-list-row ${number(row, 'completed') ? 'is-complete' : ''} ${params.get('id') && params.get('id') === row.id ? 'is-focused' : ''}`}
              style={
                {
                  '--task-priority': `var(--task-priority-${number(row, 'priority')})`,
                } as CSSProperties
              }
              animate="visible"
              exit="removed"
              variants={
                {
                  visible: { opacity: 1, filter: 'none', transform: 'none' },
                  removed: (completed: Set<string>) => {
                    if (reduce) return reducedFadeOut;
                    if (!completed.has(row.id)) return fadeOut;
                    return {
                      filter: 'blur(4.5px)',
                      transform: ['scale(1)', 'scale(0.2)'],
                      opacity: 0,
                      transition: {
                        filter: { duration: 0.17, ease: 'easeInOut' },
                        transform: { delay: 0.12, duration: 0.22, ease: 'easeInOut' },
                        opacity: { delay: 0.16, duration: 0.18, ease: 'easeInOut' },
                      },
                    };
                  },
                } satisfies Variants
              }
              transition={rowTransition}
            >
              <span className="task-guide" aria-hidden="true" />
              {draggable && <TaskPriorityGrip row={row} />}
              {view === 'trash' ? (
                <Button
                  variant="ghost"
                  aria-label={`还原 ${text(row, 'title')}`}
                  onClick={() =>
                    void taskRequest('restore', {
                      id: row.id,
                      expectedVersion: row.version,
                    })
                      .then(refresh)
                      .catch((e) => notify(e.message, 'error'))
                  }
                >
                  <RotateCcw size={16} />
                </Button>
              ) : (
                <Checkbox
                  className="task-checkbox"
                  aria-label={`${number(row, 'completed') ? '标记未完成' : '完成'} ${text(row, 'title')}`}
                  checked={!!number(row, 'completed')}
                  onChange={() => toggleComplete(row)}
                />
              )}
              <div className="task-list-row-body">
                {editing === row.id ? (
                  <Input
                    className="task-inline-input"
                    aria-label="编辑任务描述"
                    autoFocus
                    maxLength={300}
                    value={inline}
                    onChange={(e) => setInline(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        cancelled.current = true;
                        setEditing(null);
                      }
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={() => {
                      if (
                        !cancelled.current &&
                        inline.trim() &&
                        inline.trim() !== text(row, 'title')
                      )
                        void patch(row, { title: inline }).then((saved) => {
                          if (saved) setEditing(null);
                        });
                      else setEditing(null);
                    }}
                  />
                ) : (
                  <span
                    className="task-text"
                    title={text(row, 'title')}
                    tabIndex={view === 'trash' ? undefined : 0}
                    onDoubleClick={() => {
                      if (view !== 'trash') {
                        cancelled.current = false;
                        setInline(text(row, 'title'));
                        setEditing(row.id);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'F2') {
                        e.preventDefault();
                        cancelled.current = false;
                        setInline(text(row, 'title'));
                        setEditing(row.id);
                      }
                    }}
                  >
                    {text(row, 'title')}
                  </span>
                )}
                <TaskMeta state={state} row={row} />
              </div>
              {view !== 'trash' && (
                <TaskMenu
                  row={row}
                  categories={categories}
                  today={today}
                  patch={(values) => {
                    void patch(row, values);
                  }}
                  edit={(focusTags) => {
                    edit(row);
                    if (focusTags)
                      setTimeout(() => document.getElementById('task-tags')?.focus(), 250);
                  }}
                  remove={() => void act(row, 'delete')}
                />
              )}
            </TaskPresenceRow>
          )),
        ])}
      </AnimatePresence>
    );
  }
  return (
    <I18nProvider locale="zh-CN">
      <div
        className={`task-list-page ${sidebar ? 'sidebar-open' : ''}`}
        data-spatial-view={calendar || view === 'quadrants' || undefined}
        data-density={options.density}
      >
        {sidebar && (
          <button
            className="task-sidebar-scrim"
            aria-label="关闭分类导航"
            onClick={() => setSidebar(false)}
          />
        )}
        <aside className="task-sidebar" aria-label="任务分类导航">
          <div className="task-sidebar-top">
            <ListTodo size={19} />
            <strong>任务清单</strong>
          </div>
          <TaskNavigation state={state} />
        </aside>
        <main ref={content} className="task-content">
          <header className="task-heading">
            <Button
              variant="ghost"
              className="task-sidebar-toggle"
              aria-label="展开分类导航"
              onClick={() => setSidebar((v) => !v)}
            >
              <Menu size={19} />
            </Button>
            <AnimatedPageHeading title={title} reduce={reduce} />
            {calendar ? (
              <div className="task-month-nav" role="group" aria-label={`按${period}切换日期`}>
                <Button
                  variant="ghost"
                  aria-label={period === '月' ? '上个月' : `上一${period}`}
                  onClick={() => stepCalendar(-1)}
                >
                  <ChevronLeft size={16} />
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
                  variant="ghost"
                  aria-label={period === '月' ? '下个月' : `下一${period}`}
                  onClick={() => stepCalendar(1)}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            ) : (
              <span>
                {taskCount} 项{view === 'quadrants' ? '待办' : '任务'}
              </span>
            )}
          </header>
          {view === 'trash' && (
            <p className="task-trash-policy">
              新移入的任务保留 {String(options.trashRetentionDays ?? 30)} 天，可在到期前还原。
            </p>
          )}
          {feed.isPending ? (
            <Loading />
          ) : feed.error ? (
            <QueryError error={feed.error} retry={() => void feed.refetch()} />
          ) : calendar ? (
            <div className="task-view-surface">
              {view === 'year' ? (
                <TaskYear
                  months={yearMonths}
                  days={days}
                  today={today}
                  openDate={openCalendarDate}
                />
              ) : view === 'calendar-week' ? (
                <TaskWeek
                  week={weeks[0]}
                  days={days}
                  today={today}
                  categories={categories}
                  create={(day) => create({ date: day })}
                  edit={edit}
                  toggle={toggleComplete}
                />
              ) : view === 'agenda' ? (
                <TaskAgenda
                  month={month}
                  days={days}
                  today={today}
                  categories={categories}
                  edit={edit}
                  toggle={toggleComplete}
                />
              ) : (
                <TaskPlacement key={month} move={move}>
                  <TaskMonth
                    weeks={weeks}
                    days={days}
                    month={month}
                    today={today}
                    categories={categories}
                    create={(date) => create({ date })}
                    edit={edit}
                    toggle={toggleComplete}
                  />
                </TaskPlacement>
              )}
            </div>
          ) : view === 'quadrants' ? (
            <div className="task-view-surface task-quadrants">
              <TaskPlacement move={move}>
                {quadrantPriorities.map((priority) => {
                  const rows = active.filter((row) => number(row, 'priority') === priority);
                  const label = `${priorities[priority]}优先级`;
                  return (
                    <TaskDropZone
                      key={priority}
                      target={{ priority }}
                      role="region"
                      aria-label={label}
                      className="task-quadrant"
                    >
                      <header className="task-quadrant-heading">
                        <span
                          className={`task-priority-dot task-priority-${priority}`}
                          aria-hidden="true"
                        />
                        <h2>{label}</h2>
                        <small>{rows.length}</small>
                        <Button
                          variant="ghost"
                          aria-label={`新建${label}任务`}
                          onClick={() => create({ priority })}
                        >
                          <Plus size={15} />
                        </Button>
                      </header>
                      <div className="task-groups task-quadrant-tasks">
                        {!rows.length && <p className="empty">暂无任务</p>}
                        {renderGroups(groupsOf(rows, 'all', today, clock), true)}
                      </div>
                    </TaskDropZone>
                  );
                })}
              </TaskPlacement>
            </div>
          ) : (
            <div className="task-groups">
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
                    view === 'trash' ? '已删除的任务会在这里显示' : '点击加号，记下下一件事'
                  }
                />
              )}
              {renderGroups(groups)}
            </div>
          )}
        </main>
        <div className="task-add-slot">
          <Button
            className="task-add"
            variant="primary"
            aria-label="新建任务"
            title="新建任务"
            onClick={() => create()}
          >
            <Plus />
          </Button>
        </div>
        <Sheet
          open={open}
          onOpenChange={(v) => {
            if (!busy) setOpen(v);
          }}
          title={draft?.id ? '编辑任务' : '新建任务'}
          footer={
            <>
              <Button disabled={busy} onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button variant="primary" type="submit" form="task-form" busy={busy}>
                保存任务
              </Button>
            </>
          }
        >
          {draft && (
            <form id="task-form" onSubmit={(e) => void save(e)} className="task-form">
              <TaskForm
                key={draft.id || 'new'}
                draft={draft}
                setDraft={setDraft}
                categories={categories}
                subtasks={feed.data?.subtasks ?? []}
                refresh={refresh}
                seriesAction={(stop) => void seriesAction(stop)}
                busy={busy}
              />
              {failure && (
                <p className="error-text" role="alert">
                  {failure}
                </p>
              )}
            </form>
          )}
        </Sheet>
        <CategorySheet state={state} />
      </div>
    </I18nProvider>
  );
}
