import { noteActions } from './note-actions';
import { Select } from '@islune/ui';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { createNodeFromContent, useEditor, EditorContent } from '@tiptap/react';
import { Selection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { NoteSuperscript, NoteSubscript } from './NoteScriptMarks';
import { NoteTextAlign } from './NoteTextAlign';
import UniqueID from '@tiptap/extension-unique-id';
import { NoteBlocks, noteNodeTypes } from './NoteBlocks';
import { NoteMenus } from './NoteMenus';
import { NoteHistory } from './NoteHistory';
import { usePluginOptions } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/plugin-management';
import { noteTypography } from './note-typography';
import { NoteTrashMenuItems } from './NoteTrashMenuItems';
import { changeNoteTrash, type NoteTrashOperation } from './note-trash';
import { AnimatePresence } from 'motion/react';
import {
  noteFromEditor,
  noteDocumentToEditor,
  noteToEditor,
  readNote,
  noteBlocks,
  noteBodyBatchThreshold,
  type NoteDocument,
} from './note-format';
import AttachmentImage, { attachmentImageNode, extractAttachmentIds } from './AttachmentImage';
import { NoteImagePaste } from './note-image-paste';
import { NoteEditing } from './note-editing';
import { NoteResources } from './NoteResources';
import { NoteCodeBlock } from './NoteCodeBlock';
import { NoteTables } from './NoteTables';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Markdown } from '@tiptap/markdown';
import { open, save } from '@islune/official-plugin-tools/host-dialog';
import {
  Download,
  FileClock,
  History,
  ImagePlus,
  Star,
  LockKeyhole,
  LockKeyholeOpen,
  MoreHorizontal,
  Tags,
} from 'lucide-react';
import {
  Button,
  confirmDialog,
  Dialog,
  DialogFooter,
  Input,
  FloatingMenu,
  FloatingMenuItem,
  PageLoading,
  Typography,
  useReducedUiMotion,
} from '@islune/ui';
import {
  surface,
  db,
  jsonArray,
  number,
  settings,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { registerSave } from '../../../../../packages/official-plugin-tools/src/desktop/services/autosave';
import { NoteBreadcrumb, type NoteBreadcrumbFolder } from './NoteBreadcrumb';
import { trackNoteTitle } from './note-header';

const parseTags = (value: string) => [
  ...new Set(
    value
      .split(/[,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
  ),
];
const noteFirstBatchSize = 128;
const noteBodyBatchSize = 384;

export { default } from './NotesWorkspace';

export const NoteEditor = memo(function NoteEditor({
  note,
  initialDocument,
  folders,
  folderPath,
  trash,
  onDocumentChange,
  navigation,
}: {
  note: Row;
  initialDocument: NoteDocument | null;
  folders: Row[];
  folderPath: NoteBreadcrumbFolder[];
  trash: boolean;
  onDocumentChange: (id: string, content: NoteDocument) => void;
  navigation: ReactNode;
}) {
  const client = useQueryClient();
  const options = usePluginOptions('official.notes');
  const typography = noteTypography(options);
  const historyEnabled = options.historyEnabled === true;
  const recording = note.history_enabled !== 0;
  const notify = useAppStore((s) => s.notify);
  const navigate = useNavigate();
  const [title, setTitle] = useState(text(note, 'title'));
  const [saveState, setSaveState] = useState('已保存');
  const [locked, setLocked] = useState(!!number(note, 'locked'));
  const [more, setMore] = useState<HTMLElement | null>(null);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    if (!historyEnabled) setHistoryOpen(false);
  }, [historyEnabled]);
  const historyHost = useRef<HTMLElement>(null);
  // Keep history layout independent of the title's inert state while scrolling.
  useLayoutEffect(() => {
    if (!historyOpen) return;
    const workspace = historyHost.current?.closest('.notes-workspace');
    workspace?.setAttribute('data-history-open', '');
    return () => workspace?.removeAttribute('data-history-open');
  }, [historyOpen]);
  const [linkModal, setLinkModal] = useState(false);
  const [url, setUrl] = useState('');
  const [tags, setTags] = useState(jsonArray(note, 'tags').join(', '));
  const dirty = useRef(false);
  const titleRef = useRef(title);
  const saveQueue = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [initialSnapshot] = useState(() => ({
    content: initialDocument ?? readNote(note.content, note.id),
    plain_text: text(note, 'plain_text'),
    tags: jsonArray(note, 'tags'),
  }));
  const snapshot = useRef({ ...initialSnapshot });
  const useBodyBatches = initialSnapshot.content.blocks.length >= noteBodyBatchThreshold;
  const [loadingContent, setLoadingContent] = useState(useBodyBatches);
  const [waitingForFirstBatch, setWaitingForFirstBatch] = useState(useBodyBatches);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const version = useRef(number(note, 'version'));
  const pending = useRef(0);
  const blocked = useRef(false);
  const [conflict, setConflict] = useState(false);
  const draftQueue = useRef(Promise.resolve());
  const editRevision = useRef(0);
  const actionLock = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const busy = actionBusy || loadingContent;
  const reduced = useReducedUiMotion();
  const editing = useMemo(
    () => ({ editable: !locked && !trash && !busy && !historyOpen, reduced }),
    [busy, historyOpen, locked, reduced, trash],
  );
  const writable = useRef(!trash && !locked);
  writable.current = editing.editable;
  const [savedEpoch, setSavedEpoch] = useState(0);
  const extensions = useMemo(
    () => [
      StarterKit.configure({
        codeBlock: false,
        // Headings already accept Enter. Selecting text must not append a paragraph.
        trailingNode: { notAfter: ['heading'] },
        link: { protocols: ['islune'], openOnClick: false, HTMLAttributes: { target: null } },
      }),
      AttachmentImage,
      NoteImagePaste.configure({ noteId: note.id }),
      NoteCodeBlock,
      NoteTables,
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
      NoteBlocks,
      UniqueID.configure({
        attributeName: 'blockId',
        types: noteNodeTypes,
        filterTransaction: () => writable.current,
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      NoteSuperscript,
      NoteSubscript,
      NoteTextAlign,
    ],
    [note.id],
  );
  // Later versions enter through the guarded synchronization effect below.
  const initialContent = useMemo(
    () =>
      noteDocumentToEditor(
        useBodyBatches ? { ...initialSnapshot.content, blocks: [] } : initialSnapshot.content,
      ),
    [initialSnapshot, useBodyBatches],
  );
  // Keep the immutable editor document until a draft or a durable save needs it.
  const pendingBody = useRef<(() => void) | null>(null);
  const materialize = useCallback(() => {
    pendingBody.current?.();
    pendingBody.current = null;
  }, []);
  const editor = useEditor({
    extensions,
    content: initialContent,
    shouldRerenderOnTransaction: false,
    editable: !trash && !locked && !busy,
    enableContentCheck: useBodyBatches,
    onUpdate: ({ editor: current, transaction }) => {
      if (!current.isEditable || transaction.getMeta('noteRevisionUpdate')) return;
      const doc = current.state.doc;
      pendingBody.current = () => {
        snapshot.current = {
          ...snapshot.current,
          content: noteFromEditor(doc.toJSON(), note.id),
          plain_text: current.getText(),
        };
        onDocumentChange(note.id, snapshot.current.content);
      };
      editRevision.current++;
      dirty.current = true;
      setSaveState('尚未保存');
    },
  });
  useEffect(() => {
    if (!editor || !loadingContent) return;
    const source = initialSnapshot.content;
    let offset = 0;
    let frame: number;
    let timer: number | undefined;
    function queueBatch() {
      frame = requestAnimationFrame(() => {
        timer = window.setTimeout(appendBatch, 0);
      });
    }
    function appendBatch() {
      if (!editor || editor.isDestroyed) return;
      try {
        const count = offset === 0 ? noteFirstBatchSize : noteBodyBatchSize;
        const blocks = source.blocks.slice(offset, offset + count);
        const batch = noteDocumentToEditor({ ...source, blocks });
        const fragment = createNodeFromContent(batch.content!, editor.schema, {
          errorOnInvalidContent: true,
        });
        const end = editor.state.doc.content.size;
        // The first batch replaces Tiptap's empty placeholder. Later batches append to it.
        const transaction = editor.state.tr.replaceWith(offset === 0 ? 0 : end, end, fragment);
        if (offset === 0) transaction.setSelection(Selection.atStart(transaction.doc));
        editor.view.dispatch(
          transaction
            .setMeta('addToHistory', false)
            .setMeta('preventUpdate', true)
            .setMeta('skipTrailingNode', true),
        );
        if (offset === 0) setWaitingForFirstBatch(false);
        offset += blocks.length;
        if (offset < source.blocks.length) queueBatch();
        else {
          onDocumentChange(note.id, source);
          setLoadingContent(false);
        }
      } catch (error) {
        setLoadError(new Error('无法加载完整笔记，原始数据已保留', { cause: error }));
      }
    }
    queueBatch();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [editor, initialSnapshot, loadingContent, note.id, onDocumentChange]);
  useEffect(() => {
    const editable = !trash && !locked && !busy && !historyOpen;
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
    if (locked) {
      editor?.commands.blur();
      setMore(null);
    }
  }, [editor, locked, trash, busy, historyOpen]);
  useEffect(() => setLocked(!!number(note, 'locked')), [note.locked]);
  const persistDraft = useCallback(() => {
    materialize();
    const value = { title: titleRef.current, ...snapshot.current, version: version.current };
    const write = async () => {
      await settings.set(`draft.notes.${note.id}`, value);
    };
    draftQueue.current = draftQueue.current.catch(() => {}).then(write);
    return draftQueue.current;
  }, [note.id, materialize]);
  const clearDraft = useCallback(
    (revision: number) => {
      const write = async () => {
        if (editRevision.current === revision && !dirty.current)
          await settings.set(`draft.notes.${note.id}`, null);
      };
      draftQueue.current = draftQueue.current.catch(() => {}).then(write);
      return draftQueue.current;
    },
    [note.id],
  );
  const flush = useCallback(async () => {
    if (!dirty.current || trash) return saveQueue.current;
    materialize();
    if (blocked.current) throw new Error('这篇笔记已有更新版本，请先另存草稿或载入最新版本');
    const revision = editRevision.current;
    const values = {
      title: titleRef.current || '未命名笔记',
      ...snapshot.current,
      import_markdown: '',
    };
    dirty.current = false;
    pending.current++;
    setSaveState('正在保存…');
    const write = async () => {
      try {
        if (blocked.current)
          throw Object.assign(new Error('笔记版本已变化，本地草稿已保留'), {
            code: 'VERSION_CONFLICT',
          });
        const saved = await db.update(
          'official.notes',
          'documents',
          note.id,
          values,
          version.current,
        );
        version.current = number(saved, 'version');
        if (editor && !editor.isDestroyed) {
          const savedContent = readNote(saved.content, note.id);
          const revisions = new Map(
            noteBlocks(savedContent).map((block) => [block.id, block.revision]),
          );
          const transaction = editor.state.tr
            .setMeta('addToHistory', false)
            .setMeta('noteRevisionUpdate', true);
          editor.state.doc.descendants((node, pos) => {
            const revision = revisions.get(node.attrs.blockId);
            if (revision && revision !== node.attrs.revision)
              transaction.setNodeMarkup(pos, undefined, { ...node.attrs, revision });
          });
          if (transaction.docChanged) {
            editor.view.dispatch(transaction);
            if (editRevision.current === revision) snapshot.current.content = savedContent;
          }
        }
        if (!dirty.current && pending.current === 1 && editRevision.current === revision) {
          await clearDraft(revision);
          if (!dirty.current) setSaveState('已保存');
        } else await persistDraft();
        await client.invalidateQueries({ queryKey: ['records', 'official.notes', 'documents'] });
      } catch (e) {
        dirty.current = true;
        if ((e as { code?: string }).code === 'VERSION_CONFLICT') {
          blocked.current = true;
          setConflict(true);
          setSaveState('版本冲突，草稿已保留');
        } else setSaveState('保存失败，保留草稿');
        await persistDraft().catch(() => {});
        notify('笔记自动保存失败', 'error', {
          temporary: false,
          description: (e as Error).message,
        });
        throw e;
      } finally {
        pending.current--;
        setSavedEpoch((value) => value + 1);
      }
    };
    saveQueue.current = saveQueue.current.catch(() => {}).then(write);
    return saveQueue.current;
  }, [note.id, trash, persistDraft, clearDraft, client, notify, editor, materialize]);
  function scheduleSave() {
    setSaveState('尚未保存');
    void persistDraft().catch(() => {});
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void flush().catch(() => {});
    }, 650);
  }
  function runAction(action: () => Promise<unknown>) {
    void action().catch((error) =>
      notify(error instanceof Error ? error.message : '操作失败，请重试', 'error'),
    );
  }
  useEffect(() => {
    titleRef.current = title;
  }, [title]);
  useEffect(() => {
    const durableSave = async () => {
      try {
        await flush();
      } catch {
        await persistDraft();
      }
    };
    const unregister = registerSave(`notes.${note.id}`, durableSave);
    return () => {
      void durableSave()
        .then(unregister)
        .catch(() => {
          /* Keep the callback available when neither document nor draft could be saved. */
        });
    };
  }, [flush, note.id, persistDraft]);
  useEffect(() => {
    if (!editor) return;
    let draftTimer: number | undefined;
    let started = 0;
    const onChange = ({ transaction }: { transaction: import('@tiptap/pm/state').Transaction }) => {
      if (transaction.getMeta('noteRevisionUpdate')) return;
      if (timer.current) clearTimeout(timer.current);
      window.clearTimeout(draftTimer);
      started ||= performance.now();
      draftTimer = window.setTimeout(
        () => {
          started = 0;
          if (dirty.current) void persistDraft().catch(() => {});
        },
        Math.min(180, Math.max(0, started + 900 - performance.now())),
      );
      timer.current = setTimeout(() => {
        if (!editor.view.composing) void flush().catch(() => {});
      }, 650);
    };
    editor.on('update', onChange);
    return () => {
      editor.off('update', onChange);
      window.clearTimeout(draftTimer);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [editor, flush, persistDraft]);
  useEffect(() => {
    if (!editor || loadingContent) return;
    let disposed = false;
    void settings
      .get<{
        title: string;
        content: object;
        plain_text?: string;
        tags?: string[];
        version?: number;
      }>(`draft.notes.${note.id}`)
      .then((draft) => {
        if (disposed || dirty.current) return;
        if (!draft) {
          if (typeof note.import_markdown === 'string' && note.import_markdown)
            editor.commands.setContent(note.import_markdown, { contentType: 'markdown' });
          return;
        }
        setTitle(draft.title);
        titleRef.current = draft.title;
        if (locked) {
          setSaveState('已锁定，有未保存草稿');
          return;
        }
        editor.commands.setContent(noteToEditor(draft.content, note.id), { emitUpdate: false });
        const draftTags = Array.isArray(draft.tags)
          ? draft.tags.filter((tag) => typeof tag === 'string')
          : jsonArray(note, 'tags');
        setTags(draftTags.join(', '));
        snapshot.current = {
          content: noteFromEditor(editor.getJSON(), note.id),
          plain_text: editor.getText(),
          tags: draftTags,
        };
        dirty.current = true;
        editRevision.current++;
        const sourceVersion =
          Number.isSafeInteger(draft.version) && Number(draft.version) > 0
            ? Number(draft.version)
            : -1;
        if (sourceVersion !== version.current) {
          version.current = sourceVersion;
          blocked.current = true;
          setConflict(true);
          setSaveState('草稿与当前版本不同，请保留副本或载入最新');
        } else setSaveState('已恢复未保存草稿');
        onDocumentChange(note.id, snapshot.current.content);
        if (!blocked.current) scheduleSave();
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [editor, note.id, loadingContent]);
  useEffect(() => {
    // A query can briefly still contain the previous row after our own save.
    // Never roll the concurrency token or selection back to that stale snapshot.
    if (!editor || loadingContent || number(note, 'version') <= version.current || pending.current)
      return;
    if (dirty.current) {
      blocked.current = true;
      setConflict(true);
      setSaveState('检测到其他设备更新，草稿已保留');
      void persistDraft().catch(() => {});
    } else {
      version.current = number(note, 'version');
      titleRef.current = text(note, 'title');
      setTitle(titleRef.current);
      setTags(jsonArray(note, 'tags').join(', '));
      editor.commands.setContent(noteToEditor(note.content, note.id), { emitUpdate: false });
      snapshot.current = {
        content: noteFromEditor(editor.getJSON(), note.id),
        plain_text: editor.getText(),
        tags: jsonArray(note, 'tags'),
      };
      onDocumentChange(note.id, snapshot.current.content);
    }
  }, [note.version, editor, savedEpoch, loadingContent]);
  async function updateMetadata(values: Record<string, unknown>) {
    if (actionLock.current) return;
    try {
      await flush();
      const row = await db.update('official.notes', 'documents', note.id, values, version.current);
      version.current = number(row, 'version');
      await client.invalidateQueries({ queryKey: ['records'] });
    } catch (e) {
      if ((e as { code?: string }).code === 'VERSION_CONFLICT') {
        blocked.current = true;
        setConflict(true);
      }
      notify((e as Error).message, 'error');
    }
  }
  async function resolveDraft(copy: boolean) {
    if (actionLock.current) return;
    actionLock.current = true;
    try {
      if (
        !copy &&
        !(await confirmDialog({
          title: '载入最新版本？',
          description: '本地草稿将被最新版本替换。需要保留时请先另存副本。',
          confirmLabel: '替换本地草稿',
          variant: 'danger',
        }))
      )
        return;
      setActionBusy(true);
      blocked.current = true;
      editor?.setEditable(false);
      await saveQueue.current.catch(() => {});
      const revision = editRevision.current;
      materialize();
      if (copy) {
        const row = await db.insert('official.notes', 'documents', {
          title: `${titleRef.current}（本地副本）`,
          ...snapshot.current,
        });
        if (revision !== editRevision.current) {
          await persistDraft();
          notify('副本已保存，原草稿中仍有较新的修改');
          return;
        }
        dirty.current = false;
        await clearDraft(revision);
        await client.invalidateQueries({ queryKey: ['records'] });
        navigate(`/notes?id=${row.id}`);
      } else {
        const [row] = await db.select('official.notes', 'documents', { where: { id: note.id } });
        if (!row) throw new Error('原笔记已删除，请另存本地副本');
        if (revision !== editRevision.current) throw new Error('草稿刚发生变化，已保留本地内容');
        version.current = number(row, 'version');
        dirty.current = false;
        titleRef.current = text(row, 'title');
        setTitle(titleRef.current);
        setTags(jsonArray(row, 'tags').join(', '));
        editor?.commands.setContent(noteToEditor(row.content, note.id), { emitUpdate: false });
        snapshot.current = {
          content: readNote(row.content, note.id),
          plain_text: text(row, 'plain_text'),
          tags: jsonArray(row, 'tags'),
        };
        await clearDraft(revision);
        setSaveState('已载入最新版本');
      }
      blocked.current = false;
      setConflict(false);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      actionLock.current = false;
      setActionBusy(false);
      editor?.setEditable(!trash && !locked);
    }
  }
  const keepCopy = () => resolveDraft(true);
  const loadLatest = () => resolveDraft(false);
  async function toggleLock() {
    if (actionLock.current || trash) return;
    actionLock.current = true;
    const next = !locked;
    let committed = locked;
    editor?.setEditable(false, false);
    editor?.commands.blur();
    setMore(null);
    setActionBusy(true);
    try {
      await flush();
      const row = await db.update(
        'official.notes',
        'documents',
        note.id,
        { locked: next ? 1 : 0 },
        version.current,
      );
      version.current = number(row, 'version');
      setLocked(next);
      committed = next;
      await client.invalidateQueries({ queryKey: ['records', 'official.notes', 'documents'] });
    } catch (error) {
      await persistDraft().catch(() => {});
      notify((error as Error).message, 'error');
    } finally {
      actionLock.current = false;
      setActionBusy(false);
      editor?.setEditable(!trash && !committed, false);
    }
  }
  async function updateTrash(operation: NoteTrashOperation) {
    if (actionLock.current) return;
    actionLock.current = true;
    setActionBusy(true);
    try {
      await changeNoteTrash(client, note.id, operation);
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  }
  async function exportMarkdown() {
    if (!editor) return;
    await flush();
    const safeTitle = (title || '笔记').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
    const path = await save({
      defaultPath: `${safeTitle}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (path) {
      await surface.files.exportMarkdown({
        path,
        content: `# ${title}\n\n${editor.getMarkdown()}`,
        attachmentIds: extractAttachmentIds(editor.getJSON()),
      });
      notify('笔记和图片附件已导出');
    }
  }
  async function importImage() {
    if (!editor?.isEditable) return;
    const path = await open({
      multiple: false,
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (typeof path === 'string') {
      if (!editor.isEditable) return;
      const attachment = await surface.attachments.importFile<{ id: string; name: string }>({
        path,
        resourceId: note.id,
      });
      if (!editor.isEditable) return;
      editor
        ?.chain()
        .focus()
        .insertContent(attachmentImageNode({ attachmentId: attachment.id, alt: attachment.name }))
        .run();
    }
  }
  async function showHistory() {
    if (!historyEnabled || actionLock.current || trash) return;
    actionLock.current = true;
    setActionBusy(true);
    editor?.setEditable(false, false);
    editor?.commands.blur();
    setMore(null);
    try {
      await flush();
      await client.invalidateQueries({ queryKey: ['notes-history', note.id] });
      setHistoryOpen(true);
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  }
  async function restoreHistory(revisionId: string) {
    if (actionLock.current || locked || trash || blocked.current)
      throw new Error('请先解锁笔记并处理保存冲突');
    actionLock.current = true;
    try {
      await flush();
      const saved = await noteActions.restoreNoteHistory(note.id, revisionId, version.current);
      version.current = number(saved, 'version');
      snapshot.current = {
        ...snapshot.current,
        content: readNote(saved.content, note.id),
        plain_text: text(saved, 'plain_text'),
      };
      if (editor && !editor.isDestroyed)
        editor.commands.setContent(noteToEditor(saved.content, note.id), { emitUpdate: false });
      dirty.current = false;
      editRevision.current++;
      onDocumentChange(note.id, snapshot.current.content);
      setSaveState('已保存');
      await clearDraft(editRevision.current).catch(() => {});
      // The reader keeps the restored source selected while the new event appears.
      await client.invalidateQueries({ queryKey: ['records', 'official.notes', 'documents'] });
      await client.invalidateQueries({ queryKey: ['notes-history', note.id] });
    } catch (error) {
      if ((error as { code?: string }).code === 'VERSION_CONFLICT') {
        blocked.current = true;
        setConflict(true);
        setSaveState('版本冲突，请返回笔记载入最新版本');
      }
      throw error;
    } finally {
      actionLock.current = false;
    }
  }
  if (loadError) throw loadError;
  return (
    <>
      <section
        ref={historyHost}
        className="editor-pane notes-editor"
        style={typography}
        data-locked={locked || trash}
        aria-busy={busy}
        inert={historyOpen}
      >
        <div className="notes-fixed-header" ref={trackNoteTitle}>
          <div className="notes-topbar-row">
            <div className="notes-editor-topbar">
              {navigation}
              <NoteBreadcrumb
                key={text(note, 'folder_id')}
                folders={folderPath}
                title={title || '未命名笔记'}
              />
              <div className="notes-editor-actions">
                <span
                  className={waitingForFirstBatch ? 'sr-only' : 'notes-save-status'}
                  role="status"
                >
                  {loadingContent ? '正在加载正文…' : saveState}
                </span>
                <Button
                  variant="ghost"
                  aria-label={locked ? '解锁笔记' : '锁定笔记'}
                  aria-pressed={locked}
                  disabled={trash || busy}
                  onClick={() => runAction(toggleLock)}
                >
                  {locked ? <LockKeyhole size={17} /> : <LockKeyholeOpen size={17} />}
                </Button>
                {historyEnabled && (
                  <Button
                    variant="ghost"
                    aria-label="查看历史记录"
                    data-note-tip={recording ? undefined : '查看历史记录（已暂停记录）'}
                    disabled={trash || busy}
                    onClick={() => runAction(showHistory)}
                  >
                    <History size={17} />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  aria-label="笔记更多操作"
                  disabled={loadingContent}
                  aria-haspopup="menu"
                  aria-expanded={!!more}
                  onClick={(event) => {
                    const anchor = event.currentTarget;
                    setMore((current) => (current === anchor ? null : anchor));
                  }}
                >
                  <MoreHorizontal size={18} />
                </Button>
              </div>
            </div>
          </div>
          <div className="notes-title-row">
            <div className="notes-title-field">
              {locked || trash ? (
                <h1 className="editor-title notes-static-title">{title || '未命名笔记'}</h1>
              ) : (
                <Input
                  className="editor-title"
                  aria-label="笔记标题"
                  placeholder="未命名笔记"
                  value={title}
                  disabled={busy}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    titleRef.current = event.target.value;
                    editRevision.current++;
                    dirty.current = true;
                    scheduleSave();
                  }}
                />
              )}
            </div>
          </div>
        </div>
        {trash && (
          <Button disabled={loadingContent} onClick={() => runAction(() => updateTrash('restore'))}>
            从回收站恢复
          </Button>
        )}
        <FloatingMenu
          open={!!more}
          onOpenChange={(open) => {
            if (!open) setMore(null);
          }}
          anchor={more}
          label="笔记更多操作"
          placement="bottom-end"
        >
          {!trash && (
            <>
              <FloatingMenuItem
                onSelect={() =>
                  runAction(async () =>
                    updateMetadata({ favorite: number(note, 'favorite') ? 0 : 1 }),
                  )
                }
              >
                <Star size={16} />
                {number(note, 'favorite') ? '取消收藏' : '收藏笔记'}
              </FloatingMenuItem>
              <FloatingMenuItem onSelect={() => setMetadataOpen(true)}>
                <Tags size={16} />
                标签与分组
              </FloatingMenuItem>
              {historyEnabled && (
                <>
                  <FloatingMenuItem
                    checked={recording}
                    disabled={busy}
                    onSelect={() =>
                      runAction(() => updateMetadata({ history_enabled: recording ? 0 : 1 }))
                    }
                  >
                    <FileClock size={16} />
                    记录本篇历史
                  </FloatingMenuItem>
                  <FloatingMenuItem onSelect={() => runAction(showHistory)}>
                    <History size={16} />
                    版本历史
                  </FloatingMenuItem>
                </>
              )}
              <FloatingMenuItem onSelect={() => runAction(exportMarkdown)}>
                <Download size={16} />
                导出 Markdown
              </FloatingMenuItem>
              <FloatingMenuItem disabled={locked || trash} onSelect={() => runAction(importImage)}>
                <ImagePlus size={16} />
                插入图片
              </FloatingMenuItem>
            </>
          )}
          <NoteTrashMenuItems
            trash={trash}
            onAction={(operation) => runAction(() => updateTrash(operation))}
          />
        </FloatingMenu>
        <Dialog open={metadataOpen} onOpenChange={setMetadataOpen} title="标签与分组">
          <label className="field">
            <span>分组</span>
            <Select
              aria-label="分组"
              disabled={trash}
              value={text(note, 'folder_id')}
              onChange={(event) => void updateMetadata({ folder_id: event.target.value || null })}
            >
              <option value="">未分组</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {text(folder, 'name')}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>标签</span>
            <Input
              aria-label="标签"
              placeholder="标签，用逗号分隔"
              value={tags}
              disabled={locked || trash}
              onChange={(event) => {
                setTags(event.target.value);
                snapshot.current = { ...snapshot.current, tags: parseTags(event.target.value) };
                editRevision.current++;
                dirty.current = true;
                scheduleSave();
              }}
            />
          </label>
          <DialogFooter>
            <Button onClick={() => setMetadataOpen(false)}>完成</Button>
          </DialogFooter>
        </Dialog>
        <NoteMenus
          editor={editor}
          disabled={locked || trash || busy || historyOpen}
          onLink={() => setLinkModal(true)}
          onImage={() => runAction(importImage)}
        />
        <>
          {conflict && (
            <div role="alert" className="query-error">
              <p>另一处已修改这篇笔记。本地内容已保留，自动保存已暂停。</p>
              <Button onClick={keepCopy}>另存本地副本</Button>
              <Button onClick={loadLatest}>载入最新版本</Button>
            </div>
          )}
          <Typography.Prose
            className="notes-editor-content notes-prose"
            onClick={(event) => {
              const a = (event.target as HTMLElement).closest('a');
              const href = a?.getAttribute('href');
              if (href?.startsWith('/')) {
                event.preventDefault();
                navigate(href);
              } else if (href && /^https?:\/\//.test(href)) {
                event.preventDefault();
                void surface.links.open({ url: href }).catch((e) => notify(e.message, 'error'));
              }
            }}
          >
            {waitingForFirstBatch && (
              <PageLoading className="notes-body-loading" size={56} label="正在加载正文" />
            )}
            <NoteEditing.Provider value={editing}>
              <EditorContent editor={editor} hidden={waitingForFirstBatch} />
            </NoteEditing.Provider>
            <div className="note-marker-host" />
          </Typography.Prose>
        </>
        {!trash && !loadingContent && (
          <details className="notes-resources">
            <summary>关联与引用</summary>
            <NoteResources
              noteId={note.id}
              onInsert={
                locked
                  ? undefined
                  : (ref, href) => {
                      if (!editor?.isEditable) return;
                      editor
                        ?.chain()
                        .focus()
                        .insertContent({
                          type: 'text',
                          text: ref.resourceType + ' 引用',
                          marks: [{ type: 'link', attrs: { href } }],
                        })
                        .run();
                    }
              }
            />
          </details>
        )}
        <Dialog open={linkModal} onOpenChange={setLinkModal} title="添加链接">
          <Input
            value={url}
            placeholder="https://… 或 islune://资源引用"
            onChange={(e) => setUrl(e.target.value)}
          />
          <DialogFooter>
            <Button
              variant="primary"
              disabled={locked || !/^(https?:\/\/|islune:\/\/)/.test(url)}
              onClick={() => {
                if (!editor?.isEditable) return;
                editor?.chain().focus().setLink({ href: url }).run();
                setLinkModal(false);
                setUrl('');
              }}
            >
              插入链接
            </Button>
          </DialogFooter>
        </Dialog>
      </section>
      <AnimatePresence
        onExitComplete={() =>
          historyHost.current
            ?.querySelector<HTMLButtonElement>('button[aria-label="查看历史记录"]')
            ?.focus({ preventScroll: true })
        }
      >
        {historyOpen && (
          <NoteHistory
            documentId={note.id}
            typography={typography}
            title={title}
            locked={locked || trash}
            recording={recording}
            onClose={() => setHistoryOpen(false)}
            onRestore={restoreHistory}
          />
        )}
      </AnimatePresence>
    </>
  );
});
