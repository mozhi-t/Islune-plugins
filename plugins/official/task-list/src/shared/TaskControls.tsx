import {
  CalendarDays,
  CalendarRange,
  Calendar,
  CheckCheck,
  Folder,
  Inbox,
  LayoutGrid,
  ListTodo,
  Pin,
  Plus,
  Repeat2,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Field,
  Separator,
  ColorPicker,
  ColorArea,
  ColorSlider,
  ColorField,
  ColorSwatch,
  Label,
  Input,
  Sheet,
} from '@islune/ui';
import {
  jsonArray,
  number,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { taskRequest } from '../desktop/task-actions';
import { CategoryMenu } from '../desktop/TaskMenus';
import { dateOf, isCalendarView, matches, overdue, type View } from '../desktop/task-model';

import { trashCountdown } from '../../../../../packages/official-plugin-tools/src/desktop/services/trash-retention';

import type { TaskState } from './useTasks';

export function TaskNavigation({ state }: { state: TaskState }) {
  const {
    view,
    navigate,
    tasks,
    today,
    active,
    categories,
    setCategory,
    setFailure,
    setView,
    refresh,
    notify,
  } = state;
  const nav = (v: View, label: string, Icon: typeof ListTodo) => (
    <Button
      variant="ghost"
      className={`task-nav ${view === v ? 'selected' : ''}`}
      aria-current={view === v ? 'page' : undefined}
      onClick={() => navigate(v)}
    >
      <Icon size={17} />
      <span>{label}</span>
      <small>
        {isCalendarView(v) || v === 'quadrants'
          ? ''
          : v === 'trash'
            ? tasks.filter((r) => r.deleted_at).length || ''
            : v === 'completed'
              ? tasks.filter((r) => !r.deleted_at && number(r, 'completed')).length || ''
              : active.filter((r) => matches(r, v, today)).length || ''}
      </small>
    </Button>
  );
  return (
    <>
      <nav>
        {nav('all', '所有任务', Inbox)}
        {nav('today', '今天任务', CalendarDays)}
        {nav('week', '近7天任务', CalendarRange)}
        {nav('year', '年视图', Calendar)}
        {nav('month', '月视图', CalendarDays)}
        {nav('calendar-week', '周视图', CalendarRange)}
        {nav('agenda', '日程视图', ListTodo)}
        {nav('quadrants', '四象限', LayoutGrid)}
      </nav>
      <Separator className="task-sidebar-divider" />
      <div className="task-category-heading">
        <span>分类</span>
        <Button
          variant="ghost"
          aria-label="新建分类"
          onClick={() => {
            setCategory({ name: '', color: '#086ad8' });
            setFailure('');
          }}
        >
          <Plus size={15} />
        </Button>
      </div>
      <nav className="task-category-nav">
        {nav('category:', '未分类', Folder)}
        {categories.map((c) => (
          <div className="task-category-item" key={c.id}>
            <Button
              variant="ghost"
              className={`task-nav ${view === `category:${c.id}` ? 'selected' : ''}`}
              onClick={() => navigate(`category:${c.id}`)}
            >
              <Folder size={17} style={{ color: text(c, 'color', '#686b70') }} />
              <span>{text(c, 'name')}</span>
              <small>{active.filter((r) => r.project_id === c.id).length || ''}</small>
            </Button>
            <CategoryMenu
              row={c}
              edit={() => {
                setCategory({
                  id: c.id,
                  name: text(c, 'name'),
                  color: text(c, 'color', '#086ad8'),
                });
                setFailure('');
              }}
              remove={() =>
                void taskRequest('deleteCategory', { id: c.id })
                  .then(() => {
                    if (view === `category:${c.id}`) setView('all');
                    refresh();
                  })
                  .catch((e) => notify(e.message, 'error'))
              }
            />
          </div>
        ))}
      </nav>
      <Separator className="task-sidebar-divider" />
      <nav>
        {nav('completed', '已完成', CheckCheck)}
        {nav('trash', '回收站', Trash2)}
      </nav>
    </>
  );
}
export function CategorySheet({ state, className }: { state: TaskState; className?: string }) {
  const { category, setCategory, busy, saveCategory, failure } = state;
  return (
    <Sheet
      compact
      className={className}
      open={!!category}
      onOpenChange={(v) => {
        if (!v && !busy) setCategory(null);
      }}
      title={category?.id ? '编辑分类' : '新建分类'}
      footer={
        <Button type="submit" form="task-category-form" variant="primary" busy={busy}>
          保存分类
        </Button>
      }
    >
      {category && (
        <form id="task-category-form" onSubmit={(e) => void saveCategory(e)} className="task-form">
          <Field label="分类名称">
            <Input
              variant="secondary"
              autoFocus
              required
              maxLength={80}
              value={category.name}
              onChange={(e) => setCategory({ ...category, name: e.target.value })}
            />
          </Field>
          <ColorPicker
            className="task-category-color"
            value={category.color}
            onChange={(color) => setCategory({ ...category, color: color.toString('hex') })}
          >
            <Label>分类颜色</Label>
            <ColorPicker.Trigger aria-label="选择分类颜色" className="task-category-color-trigger">
              <ColorSwatch />
              <Label>{category.color}</Label>
            </ColorPicker.Trigger>
            <ColorPicker.Popover className="task-color-picker" placement="top">
              <ColorArea
                colorSpace="hsb"
                xChannel="saturation"
                yChannel="brightness"
                aria-label="分类颜色"
                className="task-color-area"
              >
                <ColorArea.Thumb />
              </ColorArea>
              <ColorSlider colorSpace="hsb" channel="hue" aria-label="色相">
                <ColorSlider.Track>
                  <ColorSlider.Thumb />
                </ColorSlider.Track>
              </ColorSlider>
              <ColorField aria-label="颜色值">
                <ColorField.Group variant="secondary">
                  <ColorField.Prefix>
                    <ColorSwatch size="xs" />
                  </ColorField.Prefix>
                  <ColorField.Input />
                </ColorField.Group>
              </ColorField>
            </ColorPicker.Popover>
          </ColorPicker>
          {failure && (
            <p role="alert" className="error-text">
              {failure}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}
export function TaskMeta({ state, row }: { state: TaskState; row: Row }) {
  const { categories, today, clock, view } = state;
  return (
    <div className="task-list-row-meta">
      {!!number(row, 'pinned') && <Pin size={12} aria-label="已置顶" />}
      {!!row.series_id && <Repeat2 size={12} aria-label="重复任务" />}
      <span className="task-list-row-labels">
        {String(categories.find((c) => c.id === row.project_id)?.name || '')}
        {jsonArray(row, 'tags').map((tag) => (
          <span className="task-tag" key={tag}>
            {' '}
            #{tag}
          </span>
        ))}
      </span>
      {dateOf(row) && (
        <time className={overdue(row, clock) ? 'overdue' : ''}>
          {dateOf(row) === today ? '今天' : dateOf(row)}
          {text(row, 'due_time') && ` ${text(row, 'due_time')}`}
        </time>
      )}
      {view === 'trash' &&
        (() => {
          const expiry = trashCountdown(
            text(row, 'deleted_at'),
            clock,
            undefined,
            text(row, 'trash_expires_at'),
          );
          return (
            <span
              className="task-trash-countdown"
              title={
                expiry.expiresAt ? new Date(expiry.expiresAt).toLocaleString('zh-CN') : undefined
              }
            >
              {expiry.label}
            </span>
          );
        })()}
    </div>
  );
}
