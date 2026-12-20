import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@islune/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({
  table: 'tasks',
  label: 'title',
  pageId: 'task-list',
  title: '任务清单',
});
export { list_records, save_record, delete_record, search_records };
export function activate() {
  output({ ready: true });
}

export function seven_day_tasks() {
  widget('近7天任务');
}
export function today_tasks() {
  widget('今日待办');
}
export function upcoming_tasks() {
  widget('即将到期任务');
}
export function task_progress() {
  widget('任务进度');
}

export function today_progress() {
  widget('今日任务进度');
}
export function task_count() {
  widget('任务总数');
}
export function today_pending() {
  widget('今日未完成');
}

export { manage_tasks, task_maintenance, on_task_write } from './procedures';

export { capture_text } from './procedures';
export { upgrade_data } from './procedures';
export { upgrade_record } from './procedures';
