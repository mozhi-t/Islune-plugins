import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@workspace/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({"table":"items","label":"content","pageId":"fragments","title":"碎片笔记"});
export { list_records, save_record, delete_record, search_records };
export function activate() { output({ ready: true }); }

export function quick_fragment() { widget("快速记录"); }
export function recent_fragments() { widget("最近笔记"); }
export function note_count() { widget("笔记总数"); }
export function random_fragment() { widget("灵感回顾"); }
export function fragments_capture() { output({ pageId: "fragments" }); }
