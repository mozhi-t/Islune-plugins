import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEditorState, type Editor } from '@tiptap/react';
import { NodeSelection, type Selection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { Button } from '@islune/ui';
import { usePluginBack } from '@islune/plugin-sdk/ui';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  AlignHorizontalDistributeCenter,
  ArrowDownFromLine,
  ArrowLeftFromLine,
  ArrowRightFromLine,
  ArrowUpFromLine,
  Bold,
  BookMarked,
  Bookmark,
  Check,
  ChevronDown,
  CirclePlus,
  Code,
  CodeXml,
  Columns3,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Palette,
  Pilcrow,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
  Type,
  Underline,
  Undo2,
  Unlink,
  type LucideIcon,
} from 'lucide-react';
import type { NoteToolbarProps } from '../shared/NoteEditor';
import { formatSelectedCells, selectedCellStyle } from '../desktop/NoteTables';
import { backgrounds, colors } from '../shared/colors';

type Panel = 'paragraph' | 'marks' | 'insert' | 'colors' | 'table' | null;
type Item = {
  name: string;
  icon: LucideIcon;
  action: () => unknown;
  active?: boolean;
  disabled?: boolean;
  caption?: string;
};
const alignments = [
  ['左对齐', AlignLeft, 'left'],
  ['居中对齐', AlignCenter, 'center'],
  ['右对齐', AlignRight, 'right'],
  ['两端对齐', AlignJustify, 'justify'],
  ['分散对齐', AlignHorizontalDistributeCenter, 'distribute'],
] as const;

function Tool({ item, expanded }: { item: Item; expanded?: boolean }) {
  const { name, icon: Icon, action, active, disabled, caption } = item;
  return (
    <Button
      className="note-tool"
      preventFocusOnPress
      variant="ghost"
      aria-label={name}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={() => action()}
    >
      {expanded ? <ChevronDown size={20} /> : <Icon size={19} />}
      {caption && <span aria-hidden="true">{caption}</span>}
    </Button>
  );
}

function ToolsRow({ label, items }: { label: string; items: Item[] }) {
  return (
    <div className="note-tool-row" role="group" aria-label={label}>
      {items.map((item) => (
        <Tool key={item.name} item={item} />
      ))}
    </div>
  );
}

// Use the editor selection (including table cells), never a DOM range belonging to a button.
function selectionState(editor: Editor) {
  const { selection } = editor.state;
  const { $from } = selection;
  const object = selection instanceof NodeSelection ? selection.node : null;
  const block = object ?? $from.parent;
  const table = editor.isActive('table');
  const cells = selection instanceof CellSelection ? selectedCellStyle(selection) : undefined;
  return {
    marks: [
      'bold',
      'italic',
      'underline',
      'strike',
      'code',
      'superscript',
      'subscript',
      'link',
      'bulletList',
      'orderedList',
      'taskList',
      'blockquote',
      'codeBlock',
    ].filter((name) => editor.isActive(name)),
    heading: block.type.name === 'heading' ? block.attrs.level : 0,
    align: block.attrs.textAlign ?? 'left',
    bookmark: !!block.attrs.bookmarked,
    blockName: block.type.name,
    ink: block.attrs.textColor,
    background: block.attrs.backgroundColor,
    color: editor.getAttributes('textStyle').color,
    highlight: editor.getAttributes('highlight').color,
    table,
    cellAlign:
      cells?.align ??
      editor.getAttributes('tableCell').align ??
      editor.getAttributes('tableHeader').align ??
      'left',
    cellFill:
      cells?.background ??
      editor.getAttributes('tableCell').backgroundColor ??
      editor.getAttributes('tableHeader').backgroundColor,
    blockAlign: table ? editor.getAttributes('table').blockAlign : block.attrs.blockAlign,
    split: table && editor.can().splitCell(),
    merge: table && editor.can().mergeCells(),
    undo: editor.can().undo(),
    redo: editor.can().redo(),
  };
}

function PalettePanel({
  editor,
  state,
}: {
  editor: Editor;
  state: ReturnType<typeof selectionState>;
}) {
  const [choice, choose] = useState(0);
  const choices = [
    {
      name: '文字颜色',
      title: '文字',
      value: state.color,
      change: (color: string | null) =>
        color ? editor.commands.setColor(color) : editor.commands.unsetColor(),
    },
    {
      name: '文字背景色',
      title: '高亮',
      value: state.highlight,
      change: (color: string | null) =>
        color ? editor.commands.setHighlight({ color }) : editor.commands.unsetHighlight(),
    },
    {
      name: '段落文字颜色',
      title: '段落',
      value: state.ink,
      change: (textColor: string | null) =>
        editor.commands.updateAttributes(state.blockName, { textColor }),
    },
    {
      name: '段落背景颜色',
      title: '段落背景',
      value: state.background,
      change: (backgroundColor: string | null) =>
        editor.commands.updateAttributes(state.blockName, { backgroundColor }),
    },
    ...(state.table
      ? [
          {
            name: '单元格背景色',
            title: '单元格',
            value: state.cellFill,
            change: (color: string | null) => setCell(editor, 'backgroundColor', color),
          },
        ]
      : []),
  ];
  const current = choices[choice] ?? choices[0];
  return (
    <>
      <div className="note-tool-row note-color-options" role="group" aria-label="颜色范围">
        {choices.map((item, i) => (
          <Button
            key={item.name}
            className="note-tool"
            preventFocusOnPress
            variant="ghost"
            aria-label={item.name}
            aria-pressed={item === current}
            onClick={() => choose(i)}
          >
            {item.title}
          </Button>
        ))}
      </div>
      <div className="note-swatches" role="group" aria-label={current.name}>
        {(choice === 0 || choice === 2 ? colors : backgrounds).map((color) => (
          <button
            type="button"
            key={color}
            aria-label={'设置颜色 ' + color}
            aria-pressed={current.value === color}
            onClick={() => current.change(color)}
          >
            <i style={{ backgroundColor: color }}>
              {current.value === color && <Check size={16} />}
            </i>
          </button>
        ))}
        <label>
          <Palette size={19} />
          <input
            type="color"
            aria-label="自定义颜色"
            value={current.value || '#202124'}
            onChange={(event) => current.change(event.target.value)}
          />
        </label>
        <Tool item={{ name: '恢复默认颜色', icon: Eraser, action: () => current.change(null) }} />
      </div>
    </>
  );
}

function setCell(editor: Editor, attr: 'align' | 'backgroundColor', value: string | null) {
  if (editor.state.selection instanceof CellSelection) formatSelectedCells(editor, attr, value);
  else editor.commands.setCellAttribute(attr, value);
}

function TablePanel({
  editor,
  state,
}: {
  editor: Editor;
  state: ReturnType<typeof selectionState>;
}) {
  const entries = [
    ['在上方插入行', '上方插行', ArrowUpFromLine, () => editor.commands.addRowBefore()],
    ['在下方插入行', '下方插行', ArrowDownFromLine, () => editor.commands.addRowAfter()],
    ['在左侧插入列', '左侧插列', ArrowLeftFromLine, () => editor.commands.addColumnBefore()],
    ['在右侧插入列', '右侧插列', ArrowRightFromLine, () => editor.commands.addColumnAfter()],
    ['删除当前行', '删除行', Rows3, () => editor.commands.deleteRow()],
    ['删除当前列', '删除列', Columns3, () => editor.commands.deleteColumn()],
    ['切换表头行', '表头', Table, () => editor.commands.toggleHeaderRow()],
    ['删除表格', '删除表格', Trash2, () => editor.commands.deleteTable()],
  ] as const;
  const items = entries.map(([name, caption, icon, action]) => ({ name, caption, icon, action }));
  const align = alignments.slice(0, 3);
  return (
    <>
      <ToolsRow
        label="单元格内容"
        items={[
          ...align.map(([name, icon, value]) => ({
            name: '单元格' + name,
            icon,
            active: value === state.cellAlign,
            action: () => setCell(editor, 'align', value),
          })),
          {
            name: state.split ? '拆分单元格' : '合并单元格',
            icon: state.split ? TableCellsSplit : TableCellsMerge,
            disabled: !state.split && !state.merge,
            action: () => editor.commands.mergeOrSplit(),
          },
        ]}
      />
      <ToolsRow label="插入行列" items={items.slice(0, 4)} />
      <ToolsRow label="调整表格" items={items.slice(4)} />
      <ToolsRow
        label="表格位置"
        items={align.map(([name, icon, value]) => ({
          name: '表格' + name,
          icon,
          caption: '表格' + name,
          active: (state.blockAlign ?? 'left') === value,
          action: () => editor.commands.updateAttributes('table', { blockAlign: value }),
        }))}
      />
    </>
  );
}

function EditingTools({
  editor,
  onImage,
  onLink,
}: {
  editor: Editor;
  onImage: () => void;
  onLink: () => void;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const saved = useRef<Selection | null>(null);
  const state = useEditorState({ editor, selector: ({ editor }) => selectionState(editor) });
  usePluginBack(
    () => {
      if (!panel || toolbar.current?.closest('[inert]')) return false;
      setPanel(null);
      return true;
    },
    { capture: true },
  );
  const [host, setHost] = useState<HTMLElement | null>(null);
  // Tiptap attaches its view in the sibling EditorContent's mount phase.
  // A render-time lookup would leave the first document without a toolbar.
  useEffect(() => {
    setHost(editor.view.dom.closest<HTMLElement>('.phone-main'));
  }, [editor]);
  useLayoutEffect(() => {
    if (!state.table && panel === 'table') setPanel(null);
  }, [panel, state.table]);
  useLayoutEffect(() => {
    const bar = toolbar.current;
    const scroller = host?.querySelector<HTMLElement>('.notes-main');
    if (!bar || !scroller || !host) return;
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!editor.isFocused || editor.isDestroyed || host.inert) return;
        const cursor = editor.view.coordsAtPos(editor.state.selection.head);
        const top =
          (host.querySelector('.phone-note-header')?.getBoundingClientRect().bottom ?? 0) + 8;
        const bottom = bar.getBoundingClientRect().top - 14;
        if (cursor.bottom > bottom) scroller.scrollTop += cursor.bottom - bottom;
        else if (cursor.top < top) scroller.scrollTop += cursor.top - top;
      });
    };
    const resize = new ResizeObserver(() => {
      scroller.style.setProperty('--note-tools-height', bar.offsetHeight + 'px');
      reveal();
    });
    resize.observe(bar);
    resize.observe(scroller);
    const dismiss = (event: Event) => {
      if (!bar.contains(event.target as Node)) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        bar.querySelector('.note-format-panel') &&
        !event.defaultPrevented
      ) {
        event.preventDefault();
        setPanel(null);
      }
    };
    editor.on('selectionUpdate', reveal).on('focus', reveal);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', escape);
    return () => {
      editor.off('selectionUpdate', reveal).off('focus', reveal);
      resize.disconnect();
      cancelAnimationFrame(frame);
      scroller.style.removeProperty('--note-tools-height');
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', escape);
    };
  }, [editor, host]);
  if (!host) return null;
  const has = (mark: string) => state.marks.includes(mark);
  const activeList = has('bulletList') || has('orderedList') || has('taskList');
  const done = (action: () => unknown) => () => {
    action();
    setPanel(null);
  };
  const chain = () => editor.chain().focus(undefined, { scrollIntoView: false });
  const bookmark: Item = {
    name: state.bookmark ? '取消书签' : '添加书签',
    caption: '书签',
    icon: state.bookmark ? BookMarked : Bookmark,
    active: state.bookmark,
    action: done(() =>
      editor.commands.updateAttributes(state.blockName, { bookmarked: !state.bookmark }),
    ),
  };
  const isImage = state.blockName === 'image';
  function paragraph() {
    if (isImage)
      return (
        <ToolsRow
          label="图片位置"
          items={[
            ...alignments.slice(0, 3).map(([name, icon, value]) => ({
              name: '图片' + name,
              icon,
              caption: name,
              active: (state.blockAlign ?? 'left') === value,
              action: () => editor.commands.updateAttributes('image', { blockAlign: value }),
            })),
            bookmark,
          ]}
        />
      );
    return (
      <>
        <ToolsRow
          label="段落类型"
          items={[
            {
              name: '正文',
              icon: Pilcrow,
              active: state.blockName === 'paragraph' && !activeList && !has('blockquote'),
              action: done(() => chain().clearNodes().setParagraph().run()),
            },
            ...([Heading1, Heading2, Heading3, Heading4] as const).map((icon, i) => {
              const level = (i + 1) as 1 | 2 | 3 | 4;
              return {
                name: 'H' + level + ' ' + ['一', '二', '三', '四'][i] + '级标题',
                icon,
                active: state.heading === level,
                action: done(() => chain().setHeading({ level }).run()),
              };
            }),
          ]}
        />
        <ToolsRow
          label="段落样式"
          items={[
            {
              name: '无序列表',
              icon: List,
              active: has('bulletList'),
              action: done(() => editor.commands.toggleBulletList()),
            },
            {
              name: '有序列表',
              icon: ListOrdered,
              active: has('orderedList'),
              action: done(() => editor.commands.toggleOrderedList()),
            },
            {
              name: '任务列表',
              icon: ListChecks,
              active: has('taskList'),
              action: done(() => editor.commands.toggleTaskList()),
            },
            {
              name: '引用',
              icon: Quote,
              active: has('blockquote'),
              action: done(() => editor.commands.toggleBlockquote()),
            },
            {
              name: '代码块',
              icon: CodeXml,
              active: has('codeBlock'),
              action: done(() => editor.commands.toggleCodeBlock()),
            },
          ]}
        />
        <ToolsRow
          label="段落对齐"
          items={alignments.map(([name, icon, value]) => ({
            name,
            icon,
            active: value === state.align,
            action: done(() => editor.commands.setTextAlign(value)),
          }))}
        />
      </>
    );
  }
  function marks() {
    return (
      <>
        <ToolsRow
          label="字体样式"
          items={[
            {
              name: '斜体',
              icon: Italic,
              active: has('italic'),
              action: () => editor.commands.toggleItalic(),
            },
            {
              name: '下划线',
              icon: Underline,
              active: has('underline'),
              action: () => editor.commands.toggleUnderline(),
            },
            {
              name: '删除线',
              icon: Strikethrough,
              active: has('strike'),
              action: () => editor.commands.toggleStrike(),
            },
            {
              name: '行内代码',
              icon: Code,
              active: has('code'),
              action: () => editor.commands.toggleCode(),
            },
          ]}
        />
        <ToolsRow
          label="其他文字格式"
          items={[
            {
              name: '上标',
              icon: Superscript,
              active: has('superscript'),
              action: () => editor.commands.toggleSuperscript(),
            },
            {
              name: '下标',
              icon: Subscript,
              active: has('subscript'),
              action: () => editor.commands.toggleSubscript(),
            },
            {
              name: has('link') ? '取消链接' : '链接',
              icon: has('link') ? Unlink : Link,
              active: has('link'),
              action: has('link') ? () => editor.commands.unsetLink() : done(onLink),
            },
            { name: '清除格式', icon: Eraser, action: () => editor.commands.unsetAllMarks() },
          ]}
        />
      </>
    );
  }
  const panels: Record<NonNullable<Panel>, () => ReactNode> = {
    paragraph,
    marks,
    table: () => <TablePanel editor={editor} state={state} />,
    colors: () => <PalettePanel editor={editor} state={state} />,
    insert: () => (
      <ToolsRow
        label="插入内容"
        items={[
          { name: '插入图片', caption: '图片', icon: ImagePlus, action: done(onImage) },
          {
            name: '插入表格',
            caption: '表格',
            icon: Table,
            action: () => {
              if (editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))
                setPanel('table');
            },
          },
          { name: '插入链接', caption: '链接', icon: Link, action: done(onLink) },
          {
            name: '分隔线',
            caption: '分隔线',
            icon: Minus,
            action: done(() => editor.commands.setHorizontalRule()),
          },
          bookmark,
        ]}
      />
    ),
  };
  function toggle(key: NonNullable<Panel>, name: string, icon: LucideIcon) {
    return (
      <Tool
        expanded={panel === key}
        item={{ name, icon, action: () => setPanel(panel === key ? null : key) }}
      />
    );
  }
  return createPortal(
    <div
      ref={toolbar}
      className="phone-note-tools"
      onPointerDownCapture={() => {
        saved.current = editor.state.selection;
      }}
      onMouseDownCapture={(event) => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
      onClickCapture={() => {
        const selection = saved.current;
        saved.current = null;
        if (!selection || editor.isDestroyed || !editor.isEditable) return;
        const { state } = editor;
        if (selection.$from.doc === state.doc && !selection.eq(state.selection)) {
          editor.view.dispatch(state.tr.setSelection(selection));
        }
      }}
    >
      {panel && (
        <div key={panel} className="note-format-panel">
          {panels[panel]()}
        </div>
      )}
      <div role="toolbar" className="note-tool-row" aria-label="笔记格式">
        {toggle('paragraph', '段落格式', Pilcrow)}
        <Tool
          item={{
            name: '加粗',
            icon: Bold,
            active: has('bold'),
            action: () => editor.commands.toggleBold(),
          }}
        />
        {toggle('marks', '文字格式', Type)}
        {toggle('colors', '颜色', Palette)}
        {state.table ? toggle('table', '表格编辑', Table) : toggle('insert', '插入', CirclePlus)}
        <Tool
          item={{
            name: '撤销',
            icon: Undo2,
            disabled: !state.undo,
            action: () => editor.commands.undo(),
          }}
        />
        <Tool
          item={{
            name: '重做',
            icon: Redo2,
            disabled: !state.redo,
            action: () => editor.commands.redo(),
          }}
        />
      </div>
    </div>,
    host,
  );
}

export function NoteTools({ editor, disabled, onImage, onLink }: NoteToolbarProps) {
  return editor && !disabled ? (
    <EditingTools editor={editor} onImage={onImage} onLink={onLink} />
  ) : null;
}
