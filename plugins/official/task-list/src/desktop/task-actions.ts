import { fromLocalInput } from './model';
import {
  call,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';

export const taskListPlugin = 'official.task-list';
export interface TaskFeed {
  tasks: Row[];
  categories: Row[];
  series: Row[];
  subtasks: Row[];
  trashRetentionDays: number;
}
function database<T>(operation: string, payload: Record<string, unknown>) {
  return call<T>('database_request', {
    pluginId: taskListPlugin,
    operation,
    payload: { table: 'tasks', ...payload },
  });
}

export function taskValues(input: Record<string, unknown>, current?: Row) {
  const values: Record<string, unknown> = { ...input };
  for (const field of [
    'purged_at',
    'trash_expires_at',
    'series_id',
    'occurrence_at',
    'overridden',
    'completed',
    'completed_at',
    'event_id',
    'recurrence',
  ])
    delete values[field];
  const row: Record<string, unknown> = { ...current, ...values };
  const title = String(row.title ?? '').trim();
  if (!title || Array.from(title).length > 300) throw new Error('请填写不超过300字的任务描述');
  if (
    row.priority != null &&
    (!Number.isInteger(row.priority) || Number(row.priority) < 0 || Number(row.priority) > 3)
  )
    throw new Error('优先级无效');
  const zone = String(row.timezone || 'Asia/Shanghai');
  const enabled = Boolean(row.notify_enabled);
  const offsets = row.reminder_offsets ?? [0];
  if (enabled && !row.due_date) throw new Error('开启通知前请先设置日期');
  if (
    enabled &&
    (!Array.isArray(offsets) ||
      !offsets.length ||
      offsets.length > 16 ||
      offsets.some((v) => !Number.isInteger(v) || v < 0 || v > 525600))
  )
    throw new Error('请选择有效的提醒提前时间');
  if ('title' in values) values.title = title;
  if (
    !current ||
    ['due_date', 'due_time', 'timezone', 'notify_enabled', 'reminder_offsets'].some(
      (k) => k in values,
    )
  ) {
    values.timezone = zone;
    values.due_at = row.due_date
      ? fromLocalInput(String(row.due_date) + 'T' + String(row.due_time || '23:59'), zone)
      : null;
    values.reminder_minutes = enabled && Array.isArray(offsets) ? offsets[0] : -1;
    if (!row.due_date) {
      values.due_date = null;
      values.due_time = null;
    }
  }
  if (current?.series_id) values.overridden = 1;
  return values;
}

export async function taskRequest<T = Row>(
  operation: string,
  payload: Record<string, unknown> = {},
) {
  const where = { id: payload.id };
  const target = { where, expectedVersion: payload.expectedVersion };
  if (operation === 'save' && !payload.repeatRule) {
    const current = payload.id
      ? (await database<Row[]>('select', { where, limit: 1 }))[0]
      : undefined;
    if (payload.id && !current) throw new Error('任务已删除');
    const values = taskValues(payload.values as Record<string, unknown>, current);
    return current
      ? database<T>('update', {
          where,
          expectedVersion: payload.expectedVersion ?? current.version,
          values,
        })
      : database<T>('insert', { values });
  }
  if (operation === 'complete') {
    const done = payload.completed !== false;
    return database<T>('update', {
      ...target,
      values: {
        completed: +done,
        completed_at: done ? new Date().toISOString() : null,
      },
    });
  }
  if (operation === 'trash') return database<T>('delete', target);
  if (operation === 'restore' || (operation === 'undo' && payload.kind === 'delete'))
    return database<T>('restore', target);
  if (operation === 'undo' && payload.kind === 'complete') {
    const previous = payload.previous as Row;
    return database<T>('update', {
      ...target,
      values: {
        completed: previous.completed,
        completed_at: previous.completed_at,
      },
    });
  }
  return call<T>('database_request', {
    pluginId: taskListPlugin,
    operation: 'procedure',
    payload: { name: operation, payload, readOnly: operation === 'list' },
  });
}
interface UndoAction {
  row: Row;
  kind: 'complete' | 'delete';
  version: number;
  toastId: string;
  done: boolean;
  busy: boolean;
}
const actions: UndoAction[] = [];
export async function undoTask(action?: UndoAction) {
  const target = action ?? [...actions].reverse().find((a) => !a.done && !a.busy);
  if (!target || target.done || target.busy) return;
  target.busy = true;
  try {
    await taskRequest('undo', {
      id: target.row.id,
      kind: target.kind,
      expectedVersion: target.version,
      previous: {
        completed: target.row.completed ?? 0,
        completed_at: target.row.completed_at ?? null,
      },
    });
    target.done = true;
    useAppStore.getState().updateToast(target.toastId, {
      action: { label: '已撤回', disabled: true, onPress: () => {} },
    });
    window.dispatchEvent(new Event('task-list-changed'));
  } catch (e) {
    useAppStore.getState().notify((e as Error).message, 'error');
  } finally {
    target.busy = false;
  }
}
export async function performTaskAction(row: Row, kind: 'complete' | 'delete') {
  const result = await taskRequest(kind === 'complete' ? 'complete' : 'trash', {
    id: row.id,
    expectedVersion: row.version,
    completed: true,
  });
  const action: UndoAction = {
    row,
    kind,
    version: Number(result.version),
    toastId: '',
    done: false,
    busy: false,
  };
  action.toastId = useAppStore
    .getState()
    .notify(kind === 'complete' ? '任务已完成' : '任务已删除', 'success', {
      duration: 8000,
      action: { label: '撤回', onPress: () => void undoTask(action) },
    });
  actions.push(action);
  if (actions.length > 50) actions.shift();
  return result;
}
