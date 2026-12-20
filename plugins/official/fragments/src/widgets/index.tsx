import './widget.css';
import { Textarea } from '@islune/ui';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { RefreshCw } from 'lucide-react';
import { Button } from '@islune/ui';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import { text } from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  type WidgetProps,
  type WidgetSettingsProps,
  WidgetOptions,
  WidgetEmpty,
  WidgetError,
  useCount,
  useRowLimit,
} from '@islune/official-plugin-tools/widget';
const aliases: Record<string, string> = {
  'quick-idea': 'quick-fragment',
  'recent-ideas': 'recent-fragments',
  'inbox-count': 'note-count',
  'random-idea': 'random-fragment',
  'ideas.recent': 'recent-fragments',
  'ideas.quick': 'quick-fragment',
  'ideas.inbox': 'note-count',
  'ideas.random': 'random-fragment',
  'fragments.recent': 'recent-fragments',
  'fragments.quick': 'quick-fragment',
  'fragments.inbox': 'note-count',
  'fragments.random': 'random-fragment',
};

export function Widget({ widget }: WidgetProps) {
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return <FragmentsWidget id={id} settings={widget.settings} />;
}

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget } = props;
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return (
    <WidgetOptions
      {...props}
      rows={!['quick-fragment', 'random-fragment', 'note-count'].includes(id)}
    ></WidgetOptions>
  );
}
function FragmentsWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 43, 3);
  const records = useRecords('official.fragments', 'items', {
    orderBy: 'updated_at',
    descending: true,
  });
  const count = useCount('official.fragments', 'items');
  const [content, setContent] = useState('');
  const [random, setRandom] = useState(() => Math.floor(Math.random() * 1000000));
  const [saved, setSaved] = useState('');
  if (records.error || (id === 'note-count' && count.error))
    return (
      <WidgetError
        error={(records.error || count.error)!}
        retry={() => {
          void records.refetch();
          void count.refetch();
        }}
      />
    );
  if (id === 'quick-fragment') {
    async function submit(event: FormEvent) {
      event.preventDefault();
      if (!content.trim()) return;
      try {
        const row = await records.insert.mutateAsync({
          content: content.trim(),
          title: content.trim().split('\n')[0].slice(0, 80),
          status: 'inbox',
        });
        setSaved(row.id);
        setContent('');
      } catch {
        /* mutation reports the failure */
      }
    }
    return (
      <form className="quick-capture" onSubmit={(event) => void submit(event)}>
        <Textarea
          className="input"
          aria-label="快速记录"
          placeholder="记下此刻的想法。"

          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setSaved('');
          }}
        />
        <div className="capture-actions">
          {saved ? (
            <Link
              style={{ fontSize: 10, color: 'var(--muted)' }}
              to={`/fragments?id=${encodeURIComponent(saved)}`}
            >
              已收集 · 查看
            </Link>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            variant="primary"
            busy={records.insert.isPending}
            disabled={!content.trim()}
          >
            记录笔记
          </Button>
        </div>
      </form>
    );
  }
  if (id === 'note-count')
    return (
      <Link to="/fragments" className="simple-count">
        <b className="widget-figure">{count.isPending ? '…' : (count.data?.count ?? 0)}</b>
        <span>条灵感</span>
      </Link>
    );
  if (records.isPending) return <div className="widget-empty">正在读取想法…</div>;
  const rows = records.rows;
  if (!rows.length) return <WidgetEmpty to="/fragments">还没有可回顾的想法</WidgetEmpty>;
  if (id === 'random-fragment') {
    const row = rows[random % rows.length];
    return (
      <>
        <Link to={`/fragments?id=${encodeURIComponent(row.id)}`}>
          <div className="idea-preview" style={{ whiteSpace: 'pre-wrap' }}>
            {text(row, 'content').slice(0, 500)}
          </div>
          <small className="muted" style={{ fontSize: 10 }}>
            {text(row, 'created_at').slice(0, 10)}
          </small>
        </Link>
        <Button
          style={{ marginTop: 12 }}
          onClick={() =>
            setRandom(
              (value) => value + 1 + Math.floor(Math.random() * Math.max(1, rows.length - 1)),
            )
          }
        >
          <RefreshCw size={12} /> 换一个
        </Button>
      </>
    );
  }
  return (
    <div className="thought-stack">
      {rows.slice(0, capacity).map((row, index) => (
        <Link
          key={row.id}
          to={`/fragments?id=${encodeURIComponent(row.id)}`}
          style={{ animationDelay: index * 45 + 'ms' }}
        >
          <i aria-hidden />
          <span>{text(row, 'content').slice(0, 160)}</span>
        </Link>
      ))}
    </div>
  );
}
