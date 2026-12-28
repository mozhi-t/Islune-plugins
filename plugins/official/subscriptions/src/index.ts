import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output, procedure } from '@islune/plugin-sdk';
import { maintain } from './reminders';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({
  table: 'services',
  label: 'name',
  pageId: 'subscriptions',
  title: '订阅管理',
});
export { list_records, save_record, delete_record, search_records };
export function activate() {
  output({ ready: true });
}

export function subscription_maintenance() {
  procedure(maintain);
}

export function monthly_cost() {
  widget('本月预计扣费');
}
export function upcoming_bills() {
  widget('即将扣费');
}
export function expiring_services() {
  widget('即将到期');
}
export function subscription_count() {
  widget('订阅数量');
}
export function category_expenses() {
  widget('订阅分类（月均）');
}
export function subscriptions_new() {
  output({ pageId: 'subscriptions' });
}
