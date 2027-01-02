import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Clock3, Ellipsis, Pencil } from 'lucide-react';
import { Button, Empty, PageLoading } from '@islune/ui';
import { PhonePage, PhoneHeader } from '@islune/official-plugin-tools/phone';
import { QueryError } from '../../../../../packages/official-plugin-tools/src/desktop/components/QueryState';
import {
  jsonArray,
  number,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { FragmentEditor, FragmentImages } from '../desktop/FragmentEditor';
import { fragmentTrashCountdown, readFragment } from '../desktop/fragment-model';
import {
  FragmentBody,
  FragmentNavigation,
  FragmentMenu,
  formatTime,
  useFragments,
} from '../shared/feed';
import '../shared/records.css';
import './fragments.css';

type Feed = ReturnType<typeof useFragments>;

function RecordCard({ row, state }: { row: Row; state: Feed }) {
  const { trash, trashNow, pending, targetId, setEditing, setMenu, select } = state;
  const created = text(row, 'created_at');
  const countdown =
    trash &&
    fragmentTrashCountdown(
      text(row, 'deleted_at'),
      trashNow,
      undefined,
      text(row, 'trash_expires_at'),
    );
  return (
    <article
      id={'fragment-' + row.id}
      className={'fragment-card' + (row.id === targetId ? ' is-target' : '')}
    >
      <header className="fragment-card-header">
        <div className="fragment-card-meta">
          <time dateTime={created}>{formatTime(created)}</time>
          {countdown && (
            <time
              className={'fragment-trash-countdown' + (countdown.urgent ? ' is-expiring' : '')}
              dateTime={countdown.expiresAt ?? undefined}
            >
              <Clock3 size={13} />
              {countdown.label}
            </time>
          )}
        </div>
        {!trash && (
          <Button
            variant="ghost"
            className="phone-icon"
            aria-label="编辑笔记"
            disabled={pending}
            onClick={() => setEditing(row)}
          >
            <Pencil size={17} />
          </Button>
        )}
        <Button
          variant="ghost"
          className="phone-icon"
          aria-label="笔记更多操作"
          disabled={pending}
          onClick={(event) => setMenu({ row, anchor: event.currentTarget })}
        >
          <Ellipsis size={19} />
        </Button>
      </header>
      <div className="fragment-body">
        <FragmentBody node={readFragment(row).doc} onTag={(path) => select(path)} />
      </div>
      <FragmentImages ids={jsonArray(row, 'attachment_ids')} />
    </article>
  );
}

function Composer({ state }: { state: Feed }) {
  const { editing, tree, options, save, setEditing, capture, refresh } = state;
  return (
    <FragmentEditor
      phone
      initial={
        editing
          ? {
              document: readFragment(editing),
              attachmentIds: jsonArray(editing, 'attachment_ids'),
              baseVersion: number(editing, 'version'),
            }
          : undefined
      }
      draftKey={editing ? 'draft.fragments.' + editing.id : 'draft.fragments.new'}
      focus={!!editing || capture}
      editing={!!editing}
      tags={tree.data ?? []}
      placeholder={String(options.placeholder ?? '现在的想法是…')}
      submitShortcut={options.submitShortcut !== false}
      onSave={(draft, separate) => save(draft, separate, editing ?? undefined)}
      onCancel={() => setEditing(null)}
      onReload={() => {
        setEditing(null);
        void refresh();
      }}
    />
  );
}

export default function Fragments() {
  const state = useFragments();
  const { options, editing, sidebarOpen, setSidebarOpen, trash, retentionDays, tag, feed, rows } =
    state;
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!state.targetId || tag || trash) scroll.current?.scrollTo({ top: 0 });
  }, [tag, trash, state.targetId]);
  const section = trash ? '回收站' : tag ? '#' + tag : '全部笔记';
  return (
    <PhonePage
      className="phone-fragments"
      drawer={{
        title: '笔记标签',
        open: sidebarOpen,
        close: () => setSidebarOpen(false),
        content: <FragmentNavigation feed={state} />,
      }}
    >
      <PhoneHeader
        title={editing ? '编辑笔记' : '碎片笔记'}
        subtitle={section}
        menu={{ label: '切换标签栏', action: () => setSidebarOpen(true), expanded: sidebarOpen }}
      />
      <div
        className="phone-feed"
        data-density={options.density}
        style={
          {
            '--fragment-font-size': String(options.fontSize ?? 14) + 'px',
            '--fragment-line-height': options.lineHeight ?? 1.8,
          } as CSSProperties
        }
      >
        <div className="phone-scroll" ref={scroll} hidden={!!editing}>
          <section
            className="phone-feed-body"
            aria-label={trash ? '回收站笔记' : tag ? '标签 ' + tag + ' 的笔记' : '全部笔记'}
          >
            {trash ? (
              <p className="fragment-trash-policy">
                新移入的笔记将在回收站保留 {retentionDays} 天。
              </p>
            ) : (
              <Composer state={{ ...state, editing: null }} />
            )}
            <QueryError error={feed.error} retry={feed.refetch} />
            {feed.isPending && (
              <PageLoading className="fragment-loading" size={64} label="正在读取碎片笔记" />
            )}
            <div className="fragment-card-list">
              {rows.map((row) => (
                <RecordCard key={row.id} row={row} state={state} />
              ))}
            </div>
            {!rows.length && !feed.isPending && !feed.error && (
              <Empty
                title={trash ? '回收站是空的' : tag ? '这个标签下还没有笔记' : '记下此刻的想法'}
                description={
                  trash ? '删除的笔记会显示在这里。' : '一句话、一张图片，或一个尚未成形的念头。'
                }
              />
            )}
            {feed.hasNextPage && (
              <Button
                className="fragment-load-more"
                busy={feed.isFetchingNextPage}
                onClick={() => void feed.fetchNextPage()}
              >
                加载更多
              </Button>
            )}
          </section>
        </div>
        {editing && (
          <div className="phone-scroll phone-fragment-edit">
            <Composer key={editing.id} state={state} />
          </div>
        )}
      </div>
      <FragmentMenu feed={state} />
    </PhonePage>
  );
}
