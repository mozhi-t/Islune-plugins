import { CellSelection } from '@tiptap/pm/tables';
import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { expect, it } from 'vitest';
import { NoteBlocks } from './NoteBlocks';
import { formatSelectedCells, NoteTables, selectedCellStyle } from './NoteTables';

it('formats mixed cell selections in one transaction and leaves other cells untouched', () => {
  const editor = new Editor({
    element: null,
    extensions: [StarterKit, NoteTables, NoteBlocks],
    content: {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: ['right', 'left', 'center'].map((align) => ({
                type: 'tableCell',
                attrs: { align, backgroundColor: '#fff3c4' },
                content: [{ type: 'paragraph' }],
              })),
            },
          ],
        },
      ],
    },
  });
  const positions: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'tableCell') positions.push(pos);
  });
  editor.commands.setCellSelection({ anchorCell: positions[1], headCell: positions[0] });
  const style = () => selectedCellStyle(editor.state.selection as CellSelection);
  expect(style()).toEqual({ align: null, background: '#fff3c4' });
  let changes = 0;
  editor.on('update', () => changes++);
  formatSelectedCells(editor, 'align', 'right');
  formatSelectedCells(editor, 'align', 'right');
  expect(changes).toBe(1);
  expect(style().align).toBe('right');
  formatSelectedCells(editor, 'backgroundColor', null);
  expect(style().background).toBeNull();
  expect(editor.state.doc.nodeAt(positions[2])?.attrs).toMatchObject({
    align: 'center',
    backgroundColor: '#fff3c4',
  });
  editor.setEditable(false, false);
  formatSelectedCells(editor, 'align', 'left');
  expect(style().align).toBe('right');
  editor.destroy();
});
