import { createRecordPlugin } from '@islune/official-plugin-tools/records';
import { output } from '@workspace/plugin-sdk';

const { list_records, save_record, delete_record, search_records, widget } = createRecordPlugin({"table":"boards","label":"title","pageId":"whiteboard","title":"白板"});
export { list_records, save_record, delete_record, search_records };
export function activate() { output({ ready: true }); }

export function recent_boards() { widget("最近白板"); }
export function favorite_boards() { widget("收藏白板"); }
export function board_preview() { widget("白板预览"); }
