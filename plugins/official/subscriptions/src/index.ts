import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@workspace/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({"table":"services","label":"name","pageId":"subscriptions","title":"订阅与开销"});
export { list_records, save_record, delete_record, search_records };
export function activate() { output({ ready: true }); }

export function monthly_cost() { widget("月均订阅成本"); }
export function upcoming_bills() { widget("即将扣费"); }
export function expiring_services() { widget("即将到期"); }
export function subscription_count() { widget("订阅数量"); }
export function category_expenses() { widget("分类开销"); }
export function subscriptions_new() { output({ pageId: "subscriptions" }); }
