import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@workspace/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({"table":"tasks","label":"title","pageId":"task-list","title":"任务清单"});
export { list_records, save_record, delete_record, search_records };
export function activate() { output({ ready: true }); }

export function seven_day_tasks() { widget("近7天任务"); }
export function today_tasks() { widget("今日待办"); }
export function upcoming_tasks() { widget("即将到期任务"); }
export function task_progress() { widget("任务进度"); }
