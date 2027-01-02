import { useState, type ComponentType } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { isTauri } from '@islune/official-plugin-tools/host-core';
import { Button, confirmDialog, Loading, QueryError, Sheet } from '@islune/ui';
import { surface } from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { useAppStore } from '../../../../../packages/official-plugin-tools/src/desktop/stores/app';
import { PluginSearch } from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/PluginControls';
import type {
  PluginSettingsProps,
  PluginSettingsSheetProps,
} from '../../../../../packages/official-plugin-tools/src/plugin-settings';

interface SnapshotInventory {
  items: { id: string; title: string; count: number; lastSnapshot: string }[];
  hasMore: boolean;
}

function request<T>(operation: string, payload: object = {}) {
  return surface.database<T>({ operation: 'procedure', payload: { name: operation, payload } });
}

export type SnapshotListProps = {
  rows: SnapshotInventory['items'];
  emptyLabel: string;
  selected: Set<string>;
  locked: boolean;
  toggle: (id: string, checked: boolean) => void;
};
type SnapshotView = { List: ComponentType<SnapshotListProps>; className?: string };

export function NotePreferences({
  Panel,
  List,
  className,
  ...props
}: PluginSettingsSheetProps & SnapshotView & { Panel: ComponentType<PluginSettingsProps> }) {
  const [managing, setManaging] = useState(false);
  const native = isTauri();

  return (
    <>
      <Panel
        {...props}
        renderAction={(option, resetOptions) => {
          if (option.action === 'collection.snapshots')
            return (
              <Button variant="outline" disabled={!native} onClick={() => setManaging(true)}>
                管理
              </Button>
            );
          if (option.action.startsWith('reset.'))
            return (
              <Button
                variant="outline"
                disabled={!native}
                onClick={() => resetOptions(option.action.slice('reset.'.length) + '.')}
              >
                恢复
              </Button>
            );
          return null;
        }}
      />
      {props.open && managing && (
        <NoteSnapshotManager List={List} className={className} onClose={() => setManaging(false)} />
      )}
    </>
  );
}

function NoteSnapshotManager({ onClose, List, className }: SnapshotView & { onClose: () => void }) {
  const client = useQueryClient();
  const notify = useAppStore((state) => state.notify);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const inventory = useQuery({
    queryKey: ['notes-snapshot-inventory', search, page],
    queryFn: () => request<SnapshotInventory>('inventory', { search, offset: page * 50 }),
    placeholderData: keepPreviousData,
  });
  const rows = inventory.data?.items ?? [];

  function toggle(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function removeSnapshots() {
    const ids = [...selected];
    if (busy || !ids.length) return;
    setBusy(true);
    try {
      if (
        !(await confirmDialog({
          title: '删除历史快照',
          description: `将永久删除所选 ${ids.length} 篇笔记的历史快照。笔记正文会保留。`,
          confirmLabel: '删除快照',
          variant: 'danger',
        }))
      )
        return;
      const result = await request<{ deleted: number }>('clear', { documentIds: ids });
      setSelected(new Set());
      setPage(0);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['notes-snapshot-inventory'] }),
        client.invalidateQueries({ queryKey: ['notes-history'] }),
        client.invalidateQueries({ queryKey: ['notes-history-detail'] }),
      ]);
      notify(`已删除 ${result.deleted} 条历史快照记录`);
    } catch (error) {
      notify((error as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      className={className}
      closeButtonVariant="outline"
      open
      placement="right"
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="管理历史快照"
      footer={
        <>
          <span aria-live="polite">已选 {selected.size} 篇笔记</span>
          <Button
            variant="outline"
            outlineTone="danger"
            busy={busy}
            disabled={!selected.size}
            onClick={() => void removeSnapshots()}
          >
            删除所选快照
          </Button>
        </>
      }
    >
      <PluginSearch
        label="搜索包含快照的笔记"
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
      />
      <QueryError retryVariant="outline" error={inventory.error} retry={inventory.refetch} />
      {inventory.isPending ? (
        <Loading />
      ) : (
        <List
          rows={rows}
          emptyLabel={search ? '没有匹配的笔记' : '暂无历史快照'}
          selected={selected}
          toggle={toggle}
          locked={busy || inventory.isPlaceholderData}
        />
      )}
      {(page > 0 || inventory.data?.hasMore) && (
        <ButtonGroupNavigation
          page={page}
          busy={inventory.isPlaceholderData || busy}
          hasMore={inventory.data?.hasMore === true}
          go={setPage}
        />
      )}
    </Sheet>
  );
}

function ButtonGroupNavigation({
  page,
  busy,
  hasMore,
  go,
}: {
  page: number;
  busy: boolean;
  hasMore: boolean;
  go: (page: number) => void;
}) {
  return (
    <nav aria-label="快照分页">
      <Button variant="outline" disabled={busy || page === 0} onClick={() => go(page - 1)}>
        上一页
      </Button>
      <span> 第 {page + 1} 页 </span>
      <Button variant="outline" disabled={busy || !hasMore} onClick={() => go(page + 1)}>
        下一页
      </Button>
    </nav>
  );
}
