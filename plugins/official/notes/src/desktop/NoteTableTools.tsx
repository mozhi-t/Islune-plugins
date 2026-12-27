import { FloatingMenuItem, FloatingMenuSeparator } from '@islune/ui';
import type { CellSelection } from '@tiptap/pm/tables';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownFromLine,
  ArrowLeftFromLine,
  ArrowRightFromLine,
  ArrowUpFromLine,
  Columns3,
  PaintBucket,
  Rows3,
  TableCellsMerge,
  TableCellsSplit,
} from 'lucide-react';
import { formatSelectedCells } from './NoteTables';

export function NoteTableTools({
  editor,
  selection,
  align,
  showColors,
  toggleColors,
}: {
  editor: Editor;
  selection: CellSelection;
  align: string | null;
  showColors: boolean;
  toggleColors: () => void;
}) {
  const split = editor.can().splitCell();
  const run = (action: () => void) => {
    if (!editor.isEditable || !editor.state.selection.eq(selection)) return;
    action();
    editor.commands.focus(undefined, { scrollIntoView: false });
  };
  return (
    <div className="note-inline-tools">
      {(
        [
          ['左对齐', AlignLeft, 'left'],
          ['居中', AlignCenter, 'center'],
          ['右对齐', AlignRight, 'right'],
        ] as const
      ).map(([label, Icon, value]) => (
        <FloatingMenuItem
          key={value}
          aria-label={label}
          checked={align === value}
          closeOnSelect={false}
          onSelect={() => run(() => formatSelectedCells(editor, 'align', value))}
        >
          <Icon />
        </FloatingMenuItem>
      ))}
      <FloatingMenuItem
        aria-label="单元格背景色"
        aria-expanded={showColors}
        checked={showColors}
        closeOnSelect={false}
        onSelect={toggleColors}
      >
        <PaintBucket />
      </FloatingMenuItem>
      <FloatingMenuSeparator />
      <FloatingMenuItem
        aria-label={split ? '拆分单元格' : '合并单元格'}
        disabled={!split && !editor.can().mergeCells()}
        closeOnSelect={false}
        onSelect={() => run(() => editor.commands.mergeOrSplit())}
      >
        {split ? <TableCellsSplit /> : <TableCellsMerge />}
        {split ? '拆分' : '合并'}
      </FloatingMenuItem>
      <FloatingMenuSeparator />
      {(
        [
          ['在上方插入行', ArrowUpFromLine, 'addRowBefore'],
          ['在下方插入行', ArrowDownFromLine, 'addRowAfter'],
          ['在左侧插入列', ArrowLeftFromLine, 'addColumnBefore'],
          ['在右侧插入列', ArrowRightFromLine, 'addColumnAfter'],
        ] as const
      ).map(([label, Icon, command]) => (
        <FloatingMenuItem
          key={command}
          aria-label={label}
          closeOnSelect={false}
          onSelect={() => run(() => editor.commands[command]())}
        >
          <Icon />
        </FloatingMenuItem>
      ))}
      <FloatingMenuSeparator />
      <FloatingMenuItem
        aria-label="删除所选行"
        disabled={selection.isColSelection()}
        onSelect={() => run(() => editor.commands.deleteRow())}
      >
        <Rows3 />
        删行
      </FloatingMenuItem>
      <FloatingMenuItem
        aria-label="删除所选列"
        disabled={selection.isRowSelection()}
        onSelect={() => run(() => editor.commands.deleteColumn())}
      >
        <Columns3 />
        删列
      </FloatingMenuItem>
    </div>
  );
}
