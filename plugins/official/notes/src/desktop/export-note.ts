import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Markdown } from '@tiptap/markdown';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { NoteSuperscript, NoteSubscript } from './NoteScriptMarks';
import { exportMarkdownDocument, markdownFileName } from './note-markdown';
import { save } from '@islune/official-plugin-tools/host-dialog';
import {
  surface,
  db,
  text,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { flushAll } from '../../../../../packages/official-plugin-tools/src/desktop/services/autosave';
import { attachmentSource, extractAttachmentIds } from './attachments';
import { noteToEditor } from './note-format';

export async function exportMarkdownNote(id: string) {
  await flushAll();
  const [note] = await db.select('official.notes', 'documents', {
    where: { id },
    includeDeleted: true,
  });
  if (!note) throw new Error('笔记已不存在');
  const title = text(note, 'title') || '未命名笔记';
  const path = await save({
    defaultPath: markdownFileName(title),
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  });
  if (!path) return false;
  const content = noteToEditor(note.content, id);
  const visit = (node: typeof content) => {
    if (node.type === 'image' && node.attrs?.attachmentId)
      node.attrs.src = attachmentSource(node.attrs.attachmentId);
    node.content?.forEach(visit);
  };
  visit(content);
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      NoteSuperscript,
      NoteSubscript,
      Image,
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
    ],
    content,
    editable: false,
  });
  try {
    await surface.files.exportMarkdown({
      path,
      content: exportMarkdownDocument(title, editor.getMarkdown()),
      attachmentIds: extractAttachmentIds(note.content),
    });
  } finally {
    editor.destroy();
  }
  return true;
}
