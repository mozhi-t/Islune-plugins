import { TableKit, TableView } from '@tiptap/extension-table';
import type { Node } from '@tiptap/pm/model';
import { CellSelection } from '@tiptap/pm/tables';
import type { Editor } from '@tiptap/react';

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

export function cellSelectionAnchor(editor: Editor, selection: CellSelection) {
  const anchor = editor.view.nodeDOM(selection.$anchorCell.pos);
  const head = editor.view.nodeDOM(selection.$headCell.pos);
  if (!(anchor instanceof HTMLElement && head instanceof HTMLElement)) return null;
  return {
    // The cells can scroll horizontally inside the table independently of the editor.
    contextElement: head,
    getBoundingClientRect() {
      const a = anchor.getBoundingClientRect();
      const b = head.getBoundingClientRect();
      const left = Math.min(a.left, b.left);
      const top = Math.min(a.top, b.top);
      return new DOMRect(
        left,
        top,
        Math.max(a.right, b.right) - left,
        Math.max(a.bottom, b.bottom) - top,
      );
    },
  };
}

export function selectedCellStyle(selection: CellSelection) {
  const alignments = new Set<string>();
  const backgrounds = new Set<string | null>();
  selection.forEachCell((cell) => {
    alignments.add(cell.attrs.align ?? 'left');
    backgrounds.add(cell.attrs.backgroundColor);
  });
  return {
    align: alignments.size === 1 ? [...alignments][0] : null,
    background: backgrounds.size === 1 ? [...backgrounds][0] : null,
  };
}

export function formatSelectedCells(
  editor: Editor,
  attribute: 'align' | 'backgroundColor',
  value: string | null,
) {
  const { selection, tr } = editor.state;
  if (!editor.isEditable || !(selection instanceof CellSelection)) return;
  // setCellAttribute skips mixed selections when the first cell already matches.
  selection.forEachCell((cell, pos) => {
    if (cell.attrs[attribute] !== value) tr.setNodeAttribute(pos, attribute, value);
  });
  if (tr.docChanged) editor.view.dispatch(tr);
}
