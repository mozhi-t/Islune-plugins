import { Select, Textarea } from '@islune/ui';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Button, Field } from '@islune/ui';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import { text } from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import {
  type WidgetProps,
  type WidgetSettingsProps,
  WidgetOptions,
  WidgetEmpty,
  WidgetError,
  RecordList,
  useRowLimit,
} from '@islune/official-plugin-tools/widget';
const aliases: Record<string, string> = {
  'notes.recent': 'recent-notes',
  'notes.favorites': 'favorite-notes',
  'notes.quick': 'quick-note',
  'notes.preview': 'note-preview',
};

export function Widget({ widget }: WidgetProps) {
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return <NotesWidget id={id} settings={widget.settings} />;
}

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget, onChange } = props;
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  const withSelector = id === 'note-preview';
  const records = useRecords(widget.pluginId, 'documents', {}, withSelector);
  const settings = widget.settings;
  const update = (key: string, value: unknown) => onChange({ ...settings, [key]: value });
  return (
    <WidgetOptions {...props} rows={!['quick-note', 'note-preview'].includes(id)}>
      {withSelector && (
        <Field label="选择笔记">
          <Select
            className="input"
            value={String(settings.resourceId || '')}
            onChange={(event) => update('resourceId', event.target.value)}
          >
            <option value="">最近更新的内容</option>
            {records.rows.map((row) => (
              <option key={row.id} value={row.id}>
                {text(row, 'title', '未命名')}
              </option>
            ))}
          </Select>
          {records.error && <small role="alert">{records.error.message}</small>}
        </Field>
      )}
    </WidgetOptions>
  );
}
function NotesWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 32);
  const records = useRecords('official.notes', 'documents', {
    orderBy: 'updated_at',
    descending: true,
    ...(id === 'favorite-notes'
      ? { where: { favorite: 1 } }
      : id === 'note-preview' && settings.resourceId
        ? { where: { id: settings.resourceId } }
        : {}),
  });
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState('');
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (id === 'quick-note') {
    async function submit(event: FormEvent) {
      event.preventDefault();
      const plain = content.trim();
      if (!plain) return;
      try {
        const row = await records.insert.mutateAsync({
          title: plain.split('\n')[0].slice(0, 80),
          content: {
            type: 'doc',
            content: plain.split('\n').map((line) => ({
              type: 'paragraph',
              ...(line ? { content: [{ type: 'text', text: line }] } : {}),
            })),
          },
          plain_text: plain,
        });
        setContent('');
        setSaved(row.id);
      } catch {
        /* hook displays the storage error */
      }
    }
    return (
      <form className="quick-capture" onSubmit={(event) => void submit(event)}>
        <Textarea
          className="input"
          style={{
            resize: 'vertical',
            minHeight: 92,
            width: '100%',
            fontSize: 12,
          }}
          aria-label="快速笔记内容"
          placeholder="此刻，想记录什么？"
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setSaved('');
          }}
        />
        <div className="capture-actions">
          {saved ? (
            <Link
              to={`/notes?id=${encodeURIComponent(saved)}`}
              style={{ fontSize: 10, color: 'var(--muted)' }}
            >
              已保存 · 打开笔记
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
            <Plus size={12} /> 保存
          </Button>
        </div>
      </form>
    );
  }
  if (records.isPending) return <div className="widget-empty">正在读取笔记…</div>;
  if (!records.rows.length)
    return (
      <WidgetEmpty to="/notes">
        {id === 'note-preview' && settings.resourceId
          ? '所选笔记已删除或不可用'
          : '还没有符合条件的笔记'}
      </WidgetEmpty>
    );
  if (id === 'note-preview') {
    const row = records.rows[0];
    return (
      <Link className="excerpt" to={`/notes?id=${encodeURIComponent(row.id)}`}>
        <strong>{text(row, 'title') || '未命名笔记'}</strong>
        <span>{text(row, 'plain_text') || '这篇笔记还没有正文'}</span>
      </Link>
    );
  }
  return (
    <>
      <RecordList rows={records.rows.slice(0, capacity)} base="/notes" />
    </>
  );
}
