import StarterKit from '@tiptap/starter-kit';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { NoteSuperscript, NoteSubscript } from './NoteScriptMarks';
import { NoteTextAlign } from './NoteTextAlign';
import { NoteCodeBlock } from './NoteCodeBlock';
import { NoteTables } from './NoteTables';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Markdown, MarkdownManager } from '@tiptap/markdown';
import AttachmentImage from './AttachmentImage';
import { NoteBlocks } from './NoteBlocks';
import { blockText, noteFromEditor, readNote } from './note-format';

export function noteExtensions({ blockMarkers = true } = {}) {
  return [
    StarterKit.configure({
      codeBlock: false,
      // Headings already accept Enter. Selecting text must not append a paragraph.
      trailingNode: { notAfter: ['heading'] },
      link: { protocols: ['islune'], openOnClick: false, HTMLAttributes: { target: null } },
    }),
    AttachmentImage,
    NoteCodeBlock,
    NoteTables,
    TaskList,
    TaskItem.configure({ nested: true }),
    Markdown,
    NoteBlocks.configure({ blockMarkers }),
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    NoteSuperscript,
    NoteSubscript,
    NoteTextAlign,
  ];
}

// Commit the parsed document in the initial insert. Opening the editor, reading
// drafts and assigning block IDs can all finish after the user has left the page.
export function parseMarkdownNote(markdown: string, id: string) {
  const manager = new MarkdownManager({ extensions: noteExtensions() });
  const content = readNote(noteFromEditor(manager.parse(markdown), id), id);
  return { content, plain_text: content.blocks.map(blockText).join('\n') };
}
