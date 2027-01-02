import { Menu, Ellipsis, Clock3, Hash } from 'lucide-react';
import { Button, Empty, PageLoading } from '@islune/ui';
import { PageHeader } from '../../../../../packages/official-plugin-tools/src/desktop/components/PageHeader';
import { QueryError } from '../../../../../packages/official-plugin-tools/src/desktop/components/QueryState';
import {
  jsonArray,
  number,
  text,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { FragmentEditor, FragmentImages } from './FragmentEditor';
import { fragmentTrashCountdown, readFragment } from './fragment-model';
import {
  useFragments,
  FragmentNavigation,
  FragmentMenu,
  formatTime,
  FragmentBody,
} from '../shared/feed';
import '../shared/records.css';
import './fragments.css';

export default function Fragments() {
  const state = useFragments();
  const {
    feed,
    rows,
    tree,
    trash,
    tag,
    select,
    pending,
    retentionDays,
    trashNow,
    targetId,
    options,
    capture,
    editing,
    setEditing,
    setMenu,
    sidebarOpen,
    setSidebarOpen,
    save,
    refresh,
  } = state;
  return (
    <>
      <PageHeader title="碎片笔记" />
      <div
        className="fragments-workspace"
        data-density={options.density}
        style={
          {
            '--fragment-font-size': String(options.fontSize ?? 14) + 'px',
            '--fragment-line-height': options.lineHeight ?? 1.8,
          } as React.CSSProperties
        }
      >
        <Button
          className="fragments-mobile-toggle"
          variant="ghost"
          aria-label="切换标签栏"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((v) => !v)}
        >
          <Menu size={19} />
          {trash ? '回收站' : tag ? `#${tag}` : '全部笔记'}
        </Button>
        <aside
          className={`fragments-sidebar ${sidebarOpen ? 'is-open' : ''}`}
          aria-label="笔记标签"
        >
          <FragmentNavigation feed={state} />
        </aside>
        <section
          className="fragments-feed"
          aria-label={trash ? '回收站笔记' : tag ? `标签 ${tag} 的笔记` : '全部笔记'}
        >
          {trash ? (
            <div>
              <div className="fragments-view-title">回收站</div>
              <p className="fragment-trash-policy">
                新移入的笔记将在回收站保留 {retentionDays} 天。
              </p>
            </div>
          ) : (
            <FragmentEditor
              draftKey="draft.fragments.new"
              focus={capture}
              placeholder={String(options.placeholder ?? '现在的想法是…')}
              submitShortcut={options.submitShortcut !== false}
              tags={tree.data ?? []}
              onSave={(draft, separate) => save(draft, separate)}
            />
          )}
          {!trash && tag && (
            <div className="fragments-view-title">
              <Hash size={15} />
              {tag}
            </div>
          )}
          <QueryError error={feed.error} retry={feed.refetch} />
          {feed.isPending && (
            <PageLoading className="fragment-loading" size={64} label="正在读取碎片笔记" />
          )}
          <div className="fragment-card-list">
            {rows.map((row) => (
              <article
                key={row.id}
                id={`fragment-${row.id}`}
                className={`fragment-card ${targetId === row.id ? 'is-target' : ''}`}
              >
                {editing?.id === row.id ? (
                  <FragmentEditor
                    key={`edit-${editing.id}`}
                    initial={{
                      document: readFragment(editing),
                      attachmentIds: jsonArray(editing, 'attachment_ids'),
                      baseVersion: number(editing, 'version'),
                    }}
                    draftKey={`draft.fragments.${row.id}`}
                    tags={tree.data ?? []}
                    editing
                    submitShortcut={options.submitShortcut !== false}
                    focus
                    onSave={(draft, separate) => save(draft, separate, editing)}
                    onCancel={() => setEditing(null)}
                    onReload={() => {
                      setEditing(null);
                      void refresh();
                    }}
                  />
                ) : (
                  <>
                    <header className="fragment-card-header">
                      <div className="fragment-card-meta">
                        <time
                          dateTime={text(row, 'created_at')}
                          title={new Date(text(row, 'created_at')).toLocaleString()}
                        >
                          {formatTime(text(row, 'created_at'))}
                        </time>
                        {trash &&
                          (() => {
                            const countdown = fragmentTrashCountdown(
                              text(row, 'deleted_at'),
                              trashNow,
                              undefined,
                              text(row, 'trash_expires_at'),
                            );
                            return (
                              <time
                                className={`fragment-trash-countdown ${countdown.urgent ? 'is-expiring' : ''}`}
                                dateTime={countdown.expiresAt ?? undefined}
                                title={
                                  countdown.expiresAt
                                    ? `将于 ${new Date(countdown.expiresAt).toLocaleString()} 永久删除`
                                    : undefined
                                }
                              >
                                <Clock3 size={12} aria-hidden="true" />
                                {countdown.label}
                              </time>
                            );
                          })()}
                      </div>
                      <Button
                        variant="ghost"
                        className="fragment-more"
                        aria-label="笔记更多操作"
                        disabled={pending}
                        onClick={(e) => setMenu({ row, anchor: e.currentTarget })}
                      >
                        <Ellipsis size={17} />
                      </Button>
                    </header>
                    <div
                      className="fragment-body"
                      onDoubleClick={(e) => {
                        if (trash || (e.target as HTMLElement).closest('button,a')) return;
                        setEditing(row);
                      }}
                    >
                      <FragmentBody node={readFragment(row).doc} onTag={(path) => select(path)} />
                    </div>
                    <FragmentImages ids={jsonArray(row, 'attachment_ids')} />
                  </>
                )}
              </article>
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
      <FragmentMenu feed={state} />
    </>
  );
}
