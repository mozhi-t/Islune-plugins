import {
  procedure,
  PluginApiError,
  type TransactionContext as Tx,
  type Change,
  type DataRow as Row,
  type LocalWrite,
} from '@islune/plugin-sdk';

const templateFields = [
  'title',
  'description',
  'priority',
  'project_id',
  'tags',
  'pinned',
  'notify_enabled',
  'reminder_offsets',
  'due_time',
  'timezone',
  'due_date',
];
const pick = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => templateFields.includes(key)));
function normalize(tx: Tx, row: Row) {
  const values = pick(row);
  const title = String(row.title ?? '').trim();
  if (!title || Array.from(title).length > 300) throw new Error('请填写不超过300字的任务描述');
  if (
    row.priority != null &&
    (!Number.isInteger(row.priority) || Number(row.priority) < 0 || Number(row.priority) > 3)
  )
    throw new Error('优先级无效');
  const offsets = row.reminder_offsets ?? [0];
  if (
    row.notify_enabled &&
    (!row.due_date ||
      !Array.isArray(offsets) ||
      offsets.length < 1 ||
      offsets.length > 16 ||
      offsets.some((n) => !Number.isInteger(n) || Number(n) < 0 || Number(n) > 525600))
  )
    throw new Error('请选择有效的提醒时间');
  const timezone = String(row.timezone || 'Asia/Shanghai');
  const due = row.due_date
    ? tx.occurrences({
        timezone,
        start: String(row.due_date) + 'T' + String(row.due_time || '23:59'),
      })[0].at
    : null;
  return {
    ...values,
    title,
    timezone,
    due_at: due,
    reminder_minutes: row.notify_enabled && Array.isArray(offsets) ? Number(offsets[0]) : -1,
  };
}
function one(tx: Tx, table: string, id: string) {
  const [row] = tx.select(table, { where: { id } });
  if (!row) throw new Error('记录不存在或已删除');
  return row;
}
function check(row: Row, p: Row) {
  if (p.expectedVersion != null && row.version !== p.expectedVersion)
    throw new PluginApiError('VERSION_CONFLICT', '任务已在其他位置修改');
}
function update(table: string, row: Row, values: Row): LocalWrite {
  return {
    table,
    operation: 'update',
    id: String(row.id),
    expectedVersion: Number(row.version),
    values,
  };
}
export function on_task_write() {
  procedure<Change>((_, e) =>
    e.operation === 'restore' && e.before?.completed === 1
      ? { ...e.values, completed_cleanup_at: e.now }
      : e.values,
  );
}

export function generate(tx: Tx) {
  const series = tx.scan('series', { where: { enabled: 1 } });
  if (!series.length) return;
  const existing = new Set(
    tx
      .scan('tasks', { includeDeleted: true, fields: ['series_id', 'occurrence_at'] })
      .map((row) => row.series_id + ':' + row.occurrence_at),
  );
  for (const rule of series) {
    const dates = tx.occurrences({
      start: rule.anchor,
      timezone: rule.timezone,
      recurrence: rule.recurrence,
      after: rule.generated_until,
      days: 6,
      limit: 256,
    });
    const steps: LocalWrite[] = [];
    for (const { at, date, time } of dates) {
      const key = String(rule.id) + ':' + at;
      if (existing.has(key)) continue;
      const t = pick(rule.template as Row);
      const values = {
        ...t,
        id: 'occ-' + tx.hash(key),
        series_id: rule.id,
        occurrence_at: at,
        due_at: at,
        due_date: date,
        due_time: t.due_time ? time : null,
        timezone: rule.timezone,
      };
      steps.push({ operation: 'insert', table: 'tasks', values });
      existing.add(key);
    }
    if (dates.length)
      steps.push(update('series', rule, { generated_until: dates[dates.length - 1].at }));
    tx.write(steps);
  }
}
export function handle(tx: Tx, { action, payload: p }: { action: string; payload: Row }) {
  const id = String(p.id || '');
  switch (action) {
    case 'list':
      return {
        tasks: tx.scan('tasks', { includeDeleted: true }),
        categories: tx.scan('categories'),
        series: tx.scan('series'),
        subtasks: tx.scan('subtasks'),
        trashRetentionDays: tx.setting('trashRetentionDays') || 30,
      };
    case 'save': {
      const before = id ? one(tx, 'tasks', id) : undefined;
      if (before) check(before, p);
      const values = normalize(tx, { ...before, ...(p.values as Row) });
      if (!values.due_at || !p.repeatRule) throw new Error('重复任务必须设置日期和规则');
      const recurrence = { rrule: p.repeatRule };
      tx.occurrences({ timezone: values.timezone, start: values.due_at, recurrence, limit: 1 });
      const key = id || tx.newId();
      const series = tx.newId();
      const task = { ...values, series_id: series, occurrence_at: values.due_at, recurrence: {} };
      if (before?.series_id) throw new Error('任务已属于重复系列');
      tx.write([
        {
          operation: 'insert',
          table: 'series',
          values: {
            id: series,
            template: values,
            recurrence,
            anchor: values.due_at,
            timezone: values.timezone,
            generated_until: values.due_at,
          },
        },
        before
          ? update('tasks', before, task)
          : { operation: 'insert', table: 'tasks', values: { ...task, id: key } },
      ]);
      generate(tx);
      return one(tx, 'tasks', key);
    }
    case 'updateSeries':
    case 'stopSeries': {
      const current = one(tx, 'series', id);
      check(current, p);
      const steps = [update('series', current, { enabled: 0 })];
      if (action === 'updateSeries') {
        const values = normalize(tx, { ...(current.template as Row), ...(p.values as Row) });
        if (!values.due_at || !p.repeatRule) throw new Error('重复任务必须设置日期和规则');
        const recurrence = { rrule: p.repeatRule };
        tx.occurrences({ timezone: values.timezone, start: values.due_at, recurrence, limit: 1 });
        steps.push({
          operation: 'insert',
          table: 'series',
          values: {
            template: values,
            recurrence,
            anchor: values.due_at,
            timezone: values.timezone,
            generated_until: p.after || null,
          },
        });
      }
      for (const task of tx.scan('tasks', {
        where: { series_id: id, completed: 0, overridden: 0 },
      })) {
        if (String(task.occurrence_at) > String(p.after || ''))
          steps.push({ operation: 'delete', table: 'tasks', id: String(task.id) });
      }
      tx.write(steps);
      if (action === 'updateSeries') generate(tx);
      return { stopped: true };
    }
    case 'deleteCategory': {
      const steps: LocalWrite[] = [];
      for (const row of tx.scan('tasks', { where: { project_id: id }, includeDeleted: true }))
        steps.push({ ...update('tasks', row, { project_id: null }), includeDeleted: true });
      for (const row of tx.scan('series')) {
        const template = row.template as Row;
        if (template.project_id === id)
          steps.push(update('series', row, { template: { ...template, project_id: null } }));
      }
      tx.write([...steps, { operation: 'delete', table: 'categories', id }]);
      return true;
    }
    case 'confirmCleanup': {
      const next = p.next as Row,
        prev = p.previous as Row;
      const limit = Number(next.completedLimit ?? 1000);
      if (
        next.completedCleanup !== true ||
        next.completedOverflow !== 'purge' ||
        (prev.completedCleanup === true &&
          prev.completedOverflow === 'purge' &&
          limit >= Number(prev.completedLimit ?? 1000))
      )
        return null;
      const count = tx.scan('tasks', { fields: ['id'], where: { completed: 1 } }).length;
      return {
        title: '启用永久清理？',
        description: `当前超出上限 ${Math.max(0, count - limit)} 项。保存后，超额任务会被永久删除，无法从回收站恢复。`,
      };
    }
    default:
      throw new Error('未知的任务操作');
  }
}
export function manage_tasks() {
  procedure(handle);
}
function cleanup(tx: Tx, now: number) {
  if (tx.setting('completedCleanup') !== true) return;
  const rows = tx.scan('tasks', {
    where: { completed: 1 },
    fields: ['id', 'completed_at', 'completed_cleanup_at', 'created_at'],
  });
  const excess = Math.min(100, rows.length - Number(tx.setting('completedLimit') || 1000));
  if (excess <= 0) return;
  const rank = (r: Row) =>
    Math.max(
      Date.parse(String(r.completed_at || r.created_at)),
      Date.parse(String(r.completed_cleanup_at)) || 0,
    );
  const targets = rows
    .filter((r) => rank(r) <= now - 60000)
    .sort((a, b) => rank(a) - rank(b) || String(a.id).localeCompare(String(b.id)))
    .slice(0, excess);
  const permanent = tx.setting('completedOverflow') === 'purge';
  const steps: LocalWrite[] = [];
  for (const row of targets) {
    const id = String(row.id);
    steps.push({ operation: 'delete', table: 'tasks', id });
    if (permanent) {
      for (const child of tx.scan('subtasks', {
        where: { task_id: id },
        fields: ['id'],
        includeDeleted: true,
      }))
        steps.push({ operation: 'purge', table: 'subtasks', id: String(child.id) });
      steps.push({ operation: 'purge', table: 'tasks', id });
    }
  }
  tx.write(steps);
}
export function maintain(tx: Tx, event: { now: string; notifications: boolean; timezone: string }) {
  const now = Date.parse(event.now);
  generate(tx);
  cleanup(tx, now);
  const notifications: Row[] = [];
  if (!event.notifications) return { notifications };
  const emit = (row: Row, resource: string, at: number, minutes: number, title: string) => {
    const timestamp = at - minutes * 60000;
    if (
      !Number.isFinite(timestamp) ||
      timestamp < now - 86400000 ||
      timestamp > now + 400 * 86400000
    )
      return;
    notifications.push({
      resource,
      id: row.id,
      title,
      body: row.title,
      at: new Date(timestamp).toISOString(),
      persistent: true,
    });
  };
  for (const task of tx.scan('tasks', {
    where: { completed: 0, notify_enabled: 1 },
    fields: ['id', 'title', 'due_at', 'reminder_offsets'],
  })) {
    if (Array.isArray(task.reminder_offsets))
      for (const offset of task.reminder_offsets)
        emit(task, 'tasks', Date.parse(String(task.due_at)), Number(offset), '任务即将到期');
  }
  const reminders = tx.scan('reminders', { where: { status: 'pending', resource_type: 'events' } });
  for (const eventRow of tx.scan('events')) {
    if (
      ['migrated', 'cancelled', 'canceled'].includes(String(eventRow.status)) ||
      Number(eventRow.reminder_minutes) < 0 ||
      !eventRow.start_at
    )
      continue;
    const offsets = reminders
      .filter((r) => r.resource_id === eventRow.id)
      .map((r) => r.minutes_before);
    if (!offsets.length) offsets.push(eventRow.reminder_minutes);
    for (const offset of offsets) {
      const lead = Number(offset);
      const occurrences = tx.occurrences({
        start: eventRow.start_at,
        timezone: eventRow.timezone || event.timezone,
        recurrence: eventRow.recurrence,
        after: new Date(now - 86400000 + lead * 60000).toISOString(),
        until: new Date(now + 259200000 + lead * 60000).toISOString(),
      });
      for (const date of occurrences)
        emit(eventRow, 'events', Date.parse(date.at), lead, '日程即将开始');
    }
  }
  return { notifications };
}
export function task_maintenance() {
  procedure(maintain);
}

export function capture_text() {
  procedure<{ payload: { text: string } }>((tx, { payload }) => {
    const text = payload.text.trim();
    if (!text) throw new Error('内容不能为空');
    const id = tx.newId();
    tx.write([{ operation: 'insert', table: 'tasks', values: { id, title: text } }]);
    return { id };
  });
}

export function upgrade_data() {
  procedure<{ previousVersion: number; timezone?: string; now: string }>((tx, event) => {
    if (event.previousVersion >= 2) return;
    const tasks = tx.scan('tasks', { includeDeleted: true });
    const reminders = tx.scan('reminders');
    const writes: LocalWrite[] = [];
    const existingSeries = new Set(
      tx.scan('series', { includeDeleted: true, fields: ['id'] }).map((s) => s.id),
    );
    for (const item of tx.scan('events', { includeDeleted: true })) {
      const linked = tasks.find((task) => task.event_id === item.id);
      const id = String(linked?.id ?? 'legacy-event-' + item.id);
      if (!linked) {
        const task: Row = {
          id,
          title: item.title,
          description: item.description ?? '',
          due_at: item.start_at,
          event_id: item.id,
          project_id: item.category_id,
          recurrence: item.recurrence ?? {},
          reminder_minutes: item.reminder_minutes ?? 15,
          timezone: item.timezone || event.timezone || 'Asia/Shanghai',
          legacy_event: item,
        };
        writes.push({ operation: 'insert', table: 'tasks', values: task });
        tasks.push(task);
      } else
        writes.push({
          operation: 'update',
          table: 'tasks',
          id,
          values: { legacy_event: item },
          includeDeleted: true,
        });
      if (
        !linked?.deleted_at &&
        (item.deleted_at || item.status === 'cancelled' || item.status === 'canceled')
      )
        writes.push({ operation: 'delete', table: 'tasks', id });
      writes.push({
        operation: 'update',
        table: 'events',
        id: String(item.id),
        includeDeleted: true,
        values: { status: 'migrated', reminder_minutes: -1 },
      });
    }
    for (const task of tasks) {
      const id = String(task.id);
      const timezone = String(task.timezone || event.timezone || 'Asia/Shanghai');
      const due =
        task.due_at && Number.isFinite(Date.parse(String(task.due_at)))
          ? tx.occurrences({ start: task.due_at, timezone })[0]
          : null;
      const minutes = Number(task.reminder_minutes ?? 15);
      const offsets = reminders
        .filter(
          (r) =>
            (r.resource_type === 'tasks' && r.resource_id === id) ||
            (task.event_id && r.resource_type === 'events' && r.resource_id === task.event_id),
        )
        .map((r) => r.minutes_before);
      const values: Row = {
        due_date: due?.date ?? null,
        due_time: due?.time ?? null,
        timezone,
        notify_enabled: due && minutes >= 0 ? 1 : 0,
        reminder_offsets: offsets.length ? offsets : [Math.max(0, minutes)],
      };
      const recurrence = task.recurrence as Row;
      if (due && recurrence?.rrule) {
        const series = 'legacy-series-' + id;
        if (!existingSeries.has(series))
          writes.push({
            operation: 'insert',
            table: 'series',
            values: {
              id: series,
              template: { ...task, ...values },
              recurrence,
              anchor: recurrence.anchor || task.due_at,
              timezone,
              generated_until: event.now,
            },
          });
        Object.assign(values, { series_id: series, occurrence_at: due.at, recurrence: {} });
      }
      writes.push({ operation: 'update', table: 'tasks', id, includeDeleted: true, values });
    }
    tx.write(writes);
  });
}

export function upgrade_record() {
  procedure<{ payload: { previousVersion: number; table: string; row: Row } }>(
    (tx, { payload }) => {
      const { row, previousVersion, table } = payload;
      if (
        previousVersion !== 1 ||
        table !== 'tasks' ||
        !row.due_at ||
        !Number.isFinite(Date.parse(String(row.due_at)))
      )
        return {};
      const timezone = String(row.timezone || 'Asia/Shanghai');
      const [due] = tx.occurrences({ start: row.due_at, timezone });
      const minutes = Number(row.reminder_minutes ?? 15);
      return {
        due_date: due.date,
        due_time: due.time,
        timezone,
        notify_enabled: minutes >= 0 ? 1 : 0,
        reminder_offsets: minutes >= 0 ? [minutes] : [],
      };
    },
  );
}
