import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { createPluginContext, input, output } from '@islune/plugin-sdk';
import { convertFragment, type Conversion } from './conversion';

export function convert_fragment() {
  output(convertFragment(createPluginContext().database, input<Conversion>()));
}

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({
  table: 'items',
  label: 'content',
  pageId: 'fragments',
  title: '碎片笔记',
});
export { list_records, save_record, delete_record, search_records };
export function activate() {
  output({ ready: true });
}

export function quick_fragment() {
  widget('快速记录');
}
export function recent_fragments() {
  widget('最近碎片');
}
export function note_count() {
  widget('笔记总数');
}
export function random_fragment() {
  widget('灵感回顾');
}
export function fragments_capture() {
  output({ pageId: 'fragments' });
}

export { on_item_write, index_item } from './procedures';

export { capture_text } from './procedures';
export { upgrade_data } from './procedures';
export { upgrade_record } from './procedures';
