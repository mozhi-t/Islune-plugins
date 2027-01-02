import './widget-views.css';
import { getPluginDevice } from '@islune/plugin-sdk/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileText, Shapes } from 'lucide-react';
import { Button, Field, Input } from '@islune/ui';
import { NumberStepper } from '../../components/NumberStepper';
import { surface, text, type Row } from '../../services/core';
export interface WidgetInstance {
  widgetId: string;
  pluginId: string;
  settings: Record<string, unknown>;
}

export type WidgetProps = { widget: WidgetInstance };
export type WidgetSettingsProps = WidgetProps & {
  onChange: (settings: Record<string, unknown>) => void;
};
export const limit = (settings: Record<string, unknown>, fallback = 4) =>
  Math.min(12, Math.max(1, Math.round(Number(settings.limit) || fallback)));
export const windowDays = (settings: Record<string, unknown>) =>
  Math.min(90, Math.max(1, Math.round(Number(settings.days) || 14)));
export function WidgetEmpty({ children, to }: { children: ReactNode; to: string }) {
  return (
    <Link to={to} className="widget-quiet">
      <span aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span>{children}</span>
      <ChevronRight size={14} aria-hidden />
    </Link>
  );
}
// The compact view links to the full list. Avoid cutting a row in half when a tile shrinks.
export function useRowLimit(settings: Record<string, unknown>, height: number, fallback = 4) {
  const [viewport, setViewport] = useState(() => window.innerHeight);
  useEffect(() => {
    const resize = () => setViewport(window.innerHeight);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const rowHeight =
    getPluginDevice() === 'mobile'
      ? Math.max(48, height)
      : viewport > 145 && height <= 34
        ? 35
        : height;
  return Math.min(limit(settings, fallback), Math.max(1, Math.floor((viewport - 12) / rowHeight)));
}
export function WidgetError({ error, retry }: { error: Error; retry: () => unknown }) {
  return (
    <div className="widget-empty" role="alert">
      <p>{error.message}</p>
      <Button onClick={() => retry()}>重试</Button>
    </div>
  );
}
export function RecordList({
  rows,
  base,
  board = false,
  subtitle,
}: {
  rows: Row[];
  base: string;
  board?: boolean;
  subtitle?: (row: Row) => string;
}) {
  return (
    <div className="page-stack" data-board={board}>
      {rows.map((row, index) => (
        <Link
          key={row.id}
          className="page-slip"
          title={text(row, 'title') || text(row, 'name')}
          to={base + '?id=' + encodeURIComponent(row.id)}
          style={{ animationDelay: index * 42 + 'ms' }}
        >
          {board ? <Shapes size={17} /> : <FileText size={16} />}
          <span>
            {text(row, 'title') ||
              text(row, 'name') ||
              text(row, 'content').slice(0, 40) ||
              '未命名'}
          </span>
          <small>
            {subtitle
              ? subtitle(row).split(' · ')[0]
              : text(row, 'updated_at').slice(5, 10).replace('-', '/')}
          </small>
        </Link>
      ))}
    </div>
  );
}
export function useCount(pluginId: string, table: string, where: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ['records', pluginId, table, 'count', where],
    queryFn: () =>
      surface.database<{ count: number }>({ operation: 'count', payload: { table, where } }),
  });
}

export function WidgetOptions({
  widget,
  onChange,
  rows,
  days,
  children,
}: WidgetSettingsProps & {
  rows: boolean;
  days?: boolean;
  children?: ReactNode;
}) {
  const settings = widget.settings;
  const update = (key: string, value: unknown) => onChange({ ...settings, [key]: value });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Field label="自定义标题">
        <Input
          value={String(settings.title || '')}
          placeholder="使用默认标题"
          onChange={(event) => update('title', event.target.value)}
        />
      </Field>
      {children}
      {rows && (
        <NumberStepper
          label="显示条目"
          minValue={1}
          maxValue={12}
          value={limit(settings)}
          onChange={(value) => {
            if (Number.isInteger(value)) update('limit', value);
          }}
        />
      )}
      {days && (
        <NumberStepper
          label="未来天数"
          minValue={1}
          maxValue={90}
          value={windowDays(settings)}
          onChange={(value) => {
            if (Number.isInteger(value)) update('days', value);
          }}
        />
      )}
    </div>
  );
}
