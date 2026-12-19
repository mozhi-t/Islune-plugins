import { FloatingMenuItem, FloatingMenuSeparator } from '@islune/ui';
import { AlignCenter, AlignLeft, AlignRight, Rows3, Columns3, Trash2 } from 'lucide-react';
import type { Editor } from '@tiptap/react';

function Alignment({
  label,
  value,
  change,
}: {
  label: string;
  value: unknown;
  change: (value: string) => void;
}) {
  return (
    <div className="note-align note-object-align" role="group" aria-label={label}>
      <span>{label}</span>
      {(
        [
          ['左对齐', AlignLeft, 'left'],
          ['居中', AlignCenter, 'center'],
          ['右对齐', AlignRight, 'right'],
        ] as const
      ).map(([name, Icon, align]) => (
        <FloatingMenuItem
          key={align}
          title={name}
          aria-label={label + name}
          checked={(value ?? 'left') === align}
          onSelect={() => change(align)}
        >
          <Icon size={16} />
        </FloatingMenuItem>
      ))}
    </div>
  );
}

export function NoteObjectMenu({
  editor,
  target,
  setAttrs,
}: {
  editor: Editor;
  target: { pos: number; type: string; attrs: Record<string, unknown> };
  setAttrs: (attrs: Record<string, unknown>) => void;
}) {
  const table = target.type === 'table';
  const node = editor.state.doc.nodeAt(target.pos);
  if (!node) return null;
  const { from, to } = editor.state.selection;
  const inside = from > target.pos && to < target.pos + node.nodeSize && editor.isActive('table');
  const cell = inside ? editor.state.selection.$from.node(-1) : node.firstChild?.firstChild;
  const alignments = new Set<string>();
  if (table)
    node.forEach((row) => row.forEach((cell) => alignments.add(cell.attrs.align ?? 'left')));
  const alignAll = (align: string) => {
    if (!editor.isEditable) return;
    const tr = editor.state.tr;
    node.forEach((row, rowOffset) =>
      row.forEach((cell, cellOffset) => {
        if (cell.attrs.align !== align)
          tr.setNodeAttribute(target.pos + 2 + rowOffset + cellOffset, 'align', align);
      }),
    );
    if (tr.docChanged) editor.view.dispatch(tr);
  };
  const chain = () => {
    const command = editor.chain().focus(undefined, { scrollIntoView: false });
    // The first text position is inside table > row > cell > paragraph.
    return inside ? command : command.setTextSelection(target.pos + 4);
  };
  return (
    <>
      <Alignment
        label={table ? '表格位置' : '图片位置'}
        value={target.attrs.blockAlign}
        change={(blockAlign) => setAttrs({ blockAlign })}
      />
      {table && (
        <>
          <Alignment
            label="单元格内容"
            value={cell?.attrs.align}
            change={(align) => chain().setCellAttribute('align', align).run()}
          />
          <Alignment
            label="全部内容"
            value={alignments.size === 1 ? [...alignments][0] : 'mixed'}
            change={alignAll}
          />
          <FloatingMenuSeparator />
          {(
            [
              ['在上方插入行', Rows3, () => chain().addRowBefore().run()],
              ['在下方插入行', Rows3, () => chain().addRowAfter().run()],
              ['删除当前行', Rows3, () => chain().deleteRow().run()],
              ['在左侧插入列', Columns3, () => chain().addColumnBefore().run()],
              ['在右侧插入列', Columns3, () => chain().addColumnAfter().run()],
              ['删除当前列', Columns3, () => chain().deleteColumn().run()],
              ['切换表头行', Rows3, () => chain().toggleHeaderRow().run()],
              ['删除表格', Trash2, () => chain().deleteTable().run()],
            ] as const
          ).map(([name, Icon, action]) => (
            <FloatingMenuItem key={name} onSelect={action}>
              <Icon size={16} />
              {name}
            </FloatingMenuItem>
          ))}
        </>
      )}
      <FloatingMenuSeparator />
    </>
  );
}
