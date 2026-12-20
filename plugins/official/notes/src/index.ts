import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@islune/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({
  table: 'documents',
  label: 'title',
  pageId: 'notes',
  title: '笔记',
});
export { list_records, save_record, delete_record, search_records };
export function activate() {
  output({ ready: true });
}

export function recent_notes() {
  widget('最近笔记');
}
export function favorite_notes() {
  widget('收藏笔记');
}
export function quick_note() {
  widget('快速笔记');
}
export function note_preview() {
  widget('笔记预览');
}
export function notes_new() {
  output({ pageId: 'notes' });
}
export function notes_search() {
  output({ pageId: 'notes' });
}

export { before_save, snapshots } from './procedures';

export { capture_text } from './procedures';
export { recent_items } from './procedures';
export { attachment_metadata } from './procedures';
