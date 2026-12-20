import { Select } from '@islune/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { Field } from '@islune/ui';
import { useRecords } from '../../../../../packages/official-plugin-tools/src/desktop/hooks/useRecords';
import {
  call,
  text,
  type Row,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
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
  'whiteboard.recent': 'recent-boards',
  'whiteboard.favorites': 'favorite-boards',
  'whiteboard.preview': 'board-preview',
};

export function Widget({ widget }: WidgetProps) {
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  return <WhiteboardWidget id={id} settings={widget.settings} />;
}

export function WidgetSettings(props: WidgetSettingsProps) {
  const { widget, onChange } = props;
  const id = aliases[widget.widgetId] ?? widget.widgetId;
  const withSelector = id === 'board-preview';
  const records = useRecords(widget.pluginId, 'boards', {}, withSelector);
  const settings = widget.settings;
  const update = (key: string, value: unknown) => onChange({ ...settings, [key]: value });
  return (
    <WidgetOptions {...props} rows={!['board-preview'].includes(id)}>
      {withSelector && (
        <Field label="选择白板">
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
function WhiteboardWidget({ id, settings }: { id: string; settings: Record<string, unknown> }) {
  const capacity = useRowLimit(settings, 34);
  const records = useRecords('official.whiteboard', 'boards', {
    orderBy: 'updated_at',
    descending: true,
    ...(id === 'favorite-boards'
      ? { where: { favorite: 1 } }
      : id === 'board-preview' && settings.resourceId
        ? { where: { id: settings.resourceId } }
        : {}),
  });
  if (records.error) return <WidgetError error={records.error} retry={records.refetch} />;
  if (records.isPending) return <div className="widget-empty">正在读取白板…</div>;
  if (!records.rows.length)
    return (
      <WidgetEmpty to="/whiteboard">
        {id === 'board-preview' && settings.resourceId
          ? '所选白板已删除或不可用'
          : '还没有符合条件的白板'}
      </WidgetEmpty>
    );
  if (id === 'board-preview') return <BoardPreview board={records.rows[0]} />;
  return (
    <>
      <RecordList
        rows={records.rows.slice(0, capacity)}
        board
        base="/whiteboard"
        subtitle={(row) =>
          `${Array.isArray(row.elements) ? row.elements.filter((element) => !(element as { isDeleted?: boolean }).isDeleted).length : 0} 个元素 · ${text(row, 'updated_at').slice(0, 10)}`
        }
      />
    </>
  );
}

function BoardPreview({ board }: { board: Row }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    setImage('');
    setError('');
    async function render() {
      const elements = (Array.isArray(board.elements) ? board.elements : []) as ExcalidrawElement[];
      if (!elements.some((element) => !element.isDeleted)) return;
      const stored =
        board.files && typeof board.files === 'object'
          ? (board.files as Record<string, Record<string, unknown>>)
          : {};
      const files: BinaryFiles = {};
      for (const [id, file] of Object.entries(stored)) {
        if (typeof file.attachmentId === 'string') {
          const attachment = await call<{ dataUrl: string }>('service_request', {
            pluginId: 'official.whiteboard',
            operation: 'attachments.read',
            payload: { id: file.attachmentId },
          });
          files[id] = {
            ...file,
            dataURL: attachment.dataUrl,
          } as BinaryFiles[string];
        } else if (typeof file.dataURL === 'string')
          files[id] = file as unknown as BinaryFiles[string];
      }
      Object.assign(window, { EXCALIDRAW_ASSET_PATH: '/excalidraw/' });
      const { exportToSvg } = await import('@excalidraw/excalidraw');
      const svg = await exportToSvg({
        elements,
        appState: {
          ...((board.app_state as Partial<AppState>) ?? {}),
          exportBackground: true,
        },
        files,
      });
      objectUrl = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], {
          type: 'image/svg+xml',
        }),
      );
      if (!cancelled) setImage(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }
    void render().catch((failure) => {
      if (!cancelled) setError((failure as Error).message);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [board.id, board.version]);
  return (
    <Link
      to={`/whiteboard?id=${encodeURIComponent(board.id)}`}
      style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <strong style={{ fontSize: 12 }}>{text(board, 'title', '未命名白板')}</strong>
      {image ? (
        <img
          src={image}
          alt={`${text(board, 'title')}画布预览`}
          style={{
            width: '100%',
            flex: 1,
            minHeight: 80,
            maxHeight: 240,
            objectFit: 'contain',
            marginTop: 12,
            borderRadius: 'var(--radius)',
          }}
        />
      ) : (
        <div className="widget-empty" style={{ minHeight: 90 }}>
          {error ||
            (Array.isArray(board.elements) && board.elements.length
              ? '正在生成实际画布预览…'
              : '这张白板还是空白')}
        </div>
      )}
      <small style={{ fontSize: 10, marginTop: 7, color: 'var(--muted)' }}>
        打开白板 <ChevronRight size={10} />
      </small>
    </Link>
  );
}
