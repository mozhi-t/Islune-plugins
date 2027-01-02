import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePluginOptions } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/plugin-management';
import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { open } from '@islune/official-plugin-tools/host-dialog';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import {
  surface,
  jsonArray,
  number,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { loadRecentNotes, recordRecentNote, type RecentNote } from '../desktop/recent';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { type NoteBreadcrumbFolder } from '../desktop/NoteBreadcrumb';
import { splitMarkdownDocument } from '../desktop/note-markdown';
import { parseMarkdownNote } from '../desktop/note-extensions';
import { type NoteView } from '../desktop/NotesSidebar';
import {
  isLargeNote,
  noteBodyBatchThreshold,
  readNote,
  type NoteDocument,
} from '../desktop/note-format';
function searchNotes(rows: Row[], search: string) {
  if (!search) return rows;
  return rows.filter((row) =>
    `${text(row, 'title')} ${text(row, 'plain_text')} ${jsonArray(row, 'tags').join(' ')}`
      .toLowerCase()
      .includes(search),
  );
}

export function useNotesLibrary() {
  const [params, setParams] = useSearchParams();
  const options = usePluginOptions('official.notes');
  const [chosenFilter, setFilter] = useState<NoteView>();
  const preferred = options.defaultView;
  const filter: NoteView =
    chosenFilter ?? (preferred === 'recent' || preferred === 'favorites' ? preferred : 'all');
  const [trashNow, setTrashNow] = useState(Date.now);
  const [search, setSearch] = useState('');
  const [rowMenu, setRowMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [group, setGroup] = useState('');
  const [recent, setRecent] = useState<RecentNote[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [live, setLive] = useState<{ id: string; content: NoteDocument } | null>(null);
  const addSlot = useRef<HTMLDivElement>(null);
  const notify = useAppStore((state) => state.notify);
  const client = useQueryClient();
  const activeNotes = useRecords('official.notes', 'documents', {
    orderBy: 'updated_at',
    descending: true,
  });
  const trashedNotes = useRecords(
    'official.notes',
    'documents',
    { orderBy: 'updated_at', descending: true, includeDeleted: true, deletedOnly: true },
    filter === 'trash',
  );
  const records = filter === 'trash' ? trashedNotes : activeNotes;
  const folders = useRecords('official.notes', 'folders');
  const noteId = params.get('id');
  const selected = records.rows.find((row) => row.id === noteId);
  const selectedId = selected?.id;
  const [opening, setOpening] = useState<{ id?: string; pending: boolean }>({ pending: false });
  let loadingBody = opening.pending;
  if (opening.id !== selectedId) {
    loadingBody = !!selected && isLargeNote(selected.content, text(selected, 'plain_text'));
    setOpening({ id: selectedId, pending: loadingBody });
    if (live) setLive(null);
  }
  useEffect(() => {
    if (filter !== 'trash') return;
    const update = () => setTrashNow(Date.now());
    update();
    const timer = window.setInterval(update, 60_000);
    window.document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.document.removeEventListener('visibilitychange', update);
    };
  }, [filter]);
  useEffect(() => {
    if (!loadingBody) return;
    let cancelled = false;
    let timer: number | undefined;
    let frame = requestAnimationFrame(() => {
      const animations =
        addSlot.current?.getAnimations().map((animation) => animation.finished) ?? [];
      void Promise.allSettled(animations).then(() => {
        if (cancelled) return;
        // Paint the loading view and let the page action finish before mounting Tiptap.
        frame = requestAnimationFrame(() => {
          timer = window.setTimeout(() => setOpening({ id: selectedId, pending: false }), 0);
        });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [loadingBody, selectedId]);
  useEffect(() => {
    let active = true;
    void loadRecentNotes()
      .then((value) => {
        if (active) setRecent(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!selected) return;
    if (!text(selected, 'deleted_at')) setGroup(text(selected, 'folder_id'));
    let active = true;
    void recordRecentNote(selected.id)
      .then((value) => {
        if (active) setRecent(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selected?.id]);
  const searchTerm = search.toLowerCase();
  const directoryRows = useMemo(
    () => searchNotes(activeNotes.rows, searchTerm),
    [activeNotes.rows, searchTerm],
  );
  const rows = useMemo(() => {
    if (filter === 'trash') return searchNotes(records.rows, searchTerm);
    if (filter === 'recent')
      return directoryRows.filter((row) => recent.some((item) => item.id === row.id));
    if (filter === 'favorites') return directoryRows.filter((row) => number(row, 'favorite'));
    return directoryRows;
  }, [directoryRows, records.rows, filter, recent, searchTerm]);
  const foldersById = useMemo(
    () => new Map(folders.rows.map((folder) => [folder.id, folder])),
    [folders.rows],
  );
  const selectedFolderId = selected ? text(selected, 'folder_id') : '';
  const folderPath = useMemo(() => {
    const path: NoteBreadcrumbFolder[] = [];
    const seen = new Set<string>();
    let folder = foldersById.get(selectedFolderId);
    while (folder && !seen.has(folder.id)) {
      seen.add(folder.id);
      path.push({ id: folder.id, name: text(folder, 'name') });
      folder = foldersById.get(text(folder, 'parent_id'));
    }
    return path.length ? path.reverse() : [{ id: '', name: '未分组' }];
  }, [foldersById, selectedFolderId]);
  const onDocumentChange = useCallback(
    (id: string, content: NoteDocument) => setLive({ id, content }),
    [],
  );
  const storedDocument = useMemo<NoteDocument | null>(() => {
    try {
      return selectedId && !loadingBody ? readNote(selected?.content, selectedId) : null;
    } catch {
      /* The editor displays the format error without writing. */
      return null;
    }
  }, [selectedId, selected?.content, loadingBody]);
  const document =
    live && live.id === selectedId
      ? live.content
      : (storedDocument?.blocks.length ?? 0) < noteBodyBatchThreshold
        ? storedDocument
        : null;
  async function create(parent = group) {
    try {
      const row = await records.insert.mutateAsync({
        title: '未命名笔记',
        content: { format: 'islune.note', blocks: [] },
        folder_id: parent || null,
        sort_order:
          Math.max(
            0,
            ...records.rows
              .filter((row) => text(row, 'folder_id') === parent)
              .map((row) => number(row, 'sort_order')),
            ...folders.rows
              .filter((row) => text(row, 'parent_id') === parent)
              .map((row) => number(row, 'sort_order')),
          ) + 1024,
      });
      setFilter('all');
      setSearch('');
      setDrawerOpen(false);
      setParams({ id: row.id });
    } catch {
      /* useRecords reports the error. */
    }
  }
  async function importMarkdown() {
    try {
      const path = await open({
        filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }],
        multiple: false,
      });
      if (typeof path !== 'string') return;
      const data = await surface.files.importMarkdown<{
        resourceId: string;
        content: string;
        name: string;
        importedImages: number;
        warnings: string[];
      }>({ path });
      const { title, body } = splitMarkdownDocument(data.name, data.content);
      const row = await records.insert.mutateAsync({
        id: data.resourceId,
        title,
        ...parseMarkdownNote(body, data.resourceId),
        folder_id: group || null,
      });
      setFilter('all');
      setSearch('');
      setDrawerOpen(false);
      setParams({ id: row.id });
      notify(
        data.importedImages
          ? `Markdown 和 ${data.importedImages} 张本地图片已导入`
          : 'Markdown 已导入',
      );
      if (data.warnings.length) notify(data.warnings.join(' '));
    } catch (error) {
      notify((error as Error).message, 'error');
    }
  }
  return {
    setParams,
    filter,
    setFilter,
    trashNow,
    search,
    setSearch,
    rowMenu,
    setRowMenu,
    group,
    setGroup,
    drawerOpen,
    setDrawerOpen,
    addSlot,
    client,
    activeNotes,
    records,
    folders,
    noteId,
    selected,
    selectedId,
    loadingBody,
    directoryRows,
    rows,
    foldersById,
    folderPath,
    onDocumentChange,
    storedDocument,
    document,
    create,
    importMarkdown,
    notify,
  };
}
