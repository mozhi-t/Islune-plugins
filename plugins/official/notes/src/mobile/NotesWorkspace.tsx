import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePluginLaunch, usePluginBack } from '@islune/plugin-sdk/ui';
import { PhoneHeader, PhonePage } from '@islune/official-plugin-tools/phone';
import { ArrowLeft, Menu, MoreHorizontal, Plus, Star, X } from 'lucide-react';
import { Button, Empty, PageLoading, useReducedUiMotion } from '@islune/ui';
import { QueryError } from '../../../../../packages/official-plugin-tools/src/desktop/components/QueryState';
import { flushSave } from '../../../../../packages/official-plugin-tools/src/desktop/services/autosave';
import {
  number,
  text,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  trashCountdown,
  trashRetentionDays,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/trash-retention';
import { NotesSidebar, noteViews } from '../desktop/NotesSidebar';
import { NoteLibraryMenu } from '../desktop/NoteLibraryMenu';
import { NoteEditor, type NoteHeaderProps } from '../shared/NoteEditor';
import { useNotesLibrary } from '../shared/useNotesLibrary';
import { NoteTools } from './NoteTools';
import '../desktop/notes.css';
import './notes.css';

function EditorHeader({ navigation, actions, title, breadcrumb }: NoteHeaderProps) {
  return (
    <>
      <header className="phone-note-header">
        {navigation}
        {actions}
      </header>
      <div className="phone-note-path">{breadcrumb}</div>
      {title}
    </>
  );
}

export default function NotesWorkspace() {
  const {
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
  } = useNotesLibrary();
  const sidebarId = useId();
  const reduced = useReducedUiMotion();
  const main = useRef<HTMLDivElement>(null);
  const libraryTop = useRef(0);
  const pending = useRef(false);
  const [searchRequest, setSearchRequest] = useState(0);
  const close = useCallback(() => setDrawerOpen(false), [setDrawerOpen]);
  const open = useCallback(() => setDrawerOpen(true), [setDrawerOpen]);
  const transition = useCallback(
    async (action: () => void | Promise<void>) => {
      if (pending.current) return;
      pending.current = true;
      try {
        if (selectedId) await flushSave('notes.' + selectedId);
        else libraryTop.current = main.current?.scrollTop ?? 0;
        await action();
      } catch (error) {
        notify((error as Error).message || '保存失败，请重试', 'error');
      } finally {
        pending.current = false;
      }
    },
    [selectedId, notify],
  );
  const back = useCallback(
    () =>
      void transition(() => {
        setParams({});
      }),
    [transition, setParams],
  );
  const select = (id: string, fromTree = false) => {
    if (id === selectedId) {
      close();
      return;
    }
    void transition(() => {
      if (fromTree && filter === 'trash') setFilter('all');
      setParams({ id });
      close();
    });
  };
  const createNote = (parent?: string) => transition(() => create(parent));
  usePluginLaunch(({ command }) => {
    if (command === 'notes.new') void createNote();
    if (command === 'notes.search') {
      open();
      setSearchRequest((n) => n + 1);
    }
  });
  usePluginBack(() => {
    if (drawerOpen) return false;
    if (rowMenu) setRowMenu(null);
    else if (noteId) back();
    else if (search) setSearch('');
    else return false;
    return true;
  });
  useLayoutEffect(() => {
    if (!main.current) return;
    main.current.scrollTop = noteId ? 0 : libraryTop.current;
    main.current.focus({ preventScroll: true });
  }, [noteId]);
  const navigation = useMemo(
    () => (
      <div className="phone-note-nav">
        <Button className="phone-icon" variant="ghost" aria-label="笔记列表" onClick={back}>
          <ArrowLeft size={21} />
        </Button>
        <Button
          className="phone-icon"
          variant="ghost"
          aria-label="展开笔记侧栏"
          aria-controls={sidebarId}
          aria-expanded={drawerOpen}
          onClick={open}
        >
          <Menu size={20} />
        </Button>
      </div>
    ),
    [back, drawerOpen, open, sidebarId],
  );
  const trash = filter === 'trash';
  const loading = loadingBody || (records.isLoading && !!noteId);
  const inEditor = !!selected || loading;
  const onJump = useCallback(() => {
    close();
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }, [close]);
  return (
    <PhonePage
      className="phone-notes"
      drawer={{
        title: '笔记导航',
        open: drawerOpen,
        close,
        ownHeader: true,
        content: (
          <NotesSidebar
            rowHeight={44}
            id={sidebarId}
            visible={drawerOpen}
            searchRequest={searchRequest}
            reduced={reduced}
            rows={directoryRows}
            allRows={activeNotes.rows}
            folders={folders.rows}
            selected={selected}
            document={document}
            group={group}
            onGroup={setGroup}
            onCreateNote={createNote}
            onSelect={(id) => select(id, true)}
            onRefresh={() => client.invalidateQueries({ queryKey: ['records'] })}
            onLocate={() => setSearch('')}
            onClose={close}
            onJump={onJump}
            search={search}
            onSearch={setSearch}
            filter={filter}
            onFilter={(view) =>
              void transition(() => {
                setFilter(view);
                libraryTop.current = 0;
                setParams({});
                close();
                if (main.current) main.current.scrollTop = 0;
              })
            }
            onImport={() => void transition(importMarkdown)}
          />
        ),
      }}
    >
      {!inEditor && (
        <PhoneHeader
          title={search.trim() ? '搜索结果' : noteViews[filter]}
          subtitle={records.isLoading ? undefined : rows.length + ' 篇笔记'}
          menu={{ label: '展开笔记侧栏', action: open, expanded: drawerOpen }}
        >
          {search && (
            <Button
              variant="ghost"
              className="phone-icon"
              aria-label="清空搜索"
              onClick={() => setSearch('')}
            >
              <X size={19} />
            </Button>
          )}
          {!trash && (
            <Button
              aria-label="新建笔记"
              className="phone-icon"
              disabled={records.insert.isPending}
              onClick={() => void createNote()}
            >
              <Plus size={21} />
            </Button>
          )}
        </PhoneHeader>
      )}
      <div className="notes-main phone-scroll" ref={main} tabIndex={-1}>
        <QueryError
          error={records.error || activeNotes.error || folders.error}
          retry={() => {
            void records.refetch();
            if (trash) void activeNotes.refetch();
            void folders.refetch();
          }}
        />
        {loading ? (
          <section aria-busy="true">
            <header className="phone-note-header">{navigation}</header>
            <PageLoading size={56} label="正在加载正文" />
          </section>
        ) : selected ? (
          <NoteEditor
            key={selected.id}
            note={selected}
            initialDocument={storedDocument}
            folders={folders.rows}
            folderPath={folderPath}
            trash={trash}
            onDocumentChange={onDocumentChange}
            navigation={navigation}
            Header={EditorHeader}
            Tools={NoteTools}
            blockMarkers={false}
          />
        ) : (
          <section className="phone-note-library" aria-label={noteViews[filter]}>
            {trash && (
              <p className="notes-trash-policy">
                笔记移入回收站 {trashRetentionDays} 天后自动永久删除，可在到期前恢复。
              </p>
            )}
            {rows.length ? (
              <ul>
                {rows.map((row) => {
                  const title = text(row, 'title') || '未命名笔记';
                  const preview = text(row, 'plain_text').slice(0, 170).replace(/\s+/g, ' ').trim();
                  const folder = foldersById.get(text(row, 'folder_id'));
                  const date = new Date(text(row, 'updated_at'));
                  const countdown = trash
                    ? trashCountdown(
                        text(row, 'deleted_at'),
                        trashNow,
                        undefined,
                        text(row, 'trash_expires_at'),
                      )
                    : null;
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="notes-library-row"
                        onClick={() => select(row.id)}
                      >
                        <strong>
                          {!!number(row, 'favorite') && <Star size={14} aria-label="已收藏" />}
                          {title}
                        </strong>
                        {preview && <span>{preview}</span>}
                        <small>
                          {countdown ? (
                            <span data-urgent={countdown.urgent}>{countdown.label}</span>
                          ) : (
                            Number.isFinite(date.valueOf()) && (
                              <time dateTime={date.toISOString()}>
                                {date.toLocaleDateString('zh-CN')}
                              </time>
                            )
                          )}
                          <span>{folder ? text(folder, 'name') : '未分组'}</span>
                        </small>
                      </button>
                      <Button
                        className="phone-icon"
                        variant="ghost"
                        aria-label={'笔记操作：' + title}
                        aria-haspopup="menu"
                        aria-expanded={rowMenu?.id === row.id}
                        onClick={(event) =>
                          setRowMenu(
                            rowMenu?.id === row.id
                              ? null
                              : { id: row.id, anchor: event.currentTarget },
                          )
                        }
                      >
                        <MoreHorizontal size={19} />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : records.isLoading ? (
              <PageLoading size={56} label="正在读取笔记" />
            ) : (
              <Empty title={search.trim() ? '未找到匹配的笔记' : '暂无笔记'} />
            )}
            <NoteLibraryMenu
              note={rowMenu ? rows.find((row) => row.id === rowMenu.id) : undefined}
              anchor={rowMenu?.anchor ?? null}
              onClose={() => setRowMenu(null)}
              folders={folders.rows}
              trash={trash}
            />
          </section>
        )}
      </div>
    </PhonePage>
  );
}
