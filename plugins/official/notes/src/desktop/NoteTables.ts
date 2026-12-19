import { TableKit, TableView } from '@tiptap/extension-table';
import type { Node } from '@tiptap/pm/model';

// TableView normally refreshes only column widths after a transaction.
class NoteTableView extends TableView {
  update(node: Node) {
    if (!super.update(node)) return false;
    this.table.dataset.blockAlign = node.attrs.blockAlign ?? '';
    this.table.dataset.blockId = node.attrs.blockId ?? '';
    return true;
  }
}

export const NoteTables = TableKit.configure({ table: { View: NoteTableView } });
