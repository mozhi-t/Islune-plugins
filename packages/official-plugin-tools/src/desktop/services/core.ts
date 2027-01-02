import { createSurfaceClient } from '@islune/plugin-sdk';
import { invoke, isTauri } from '@islune/official-plugin-tools/host-core';
import { flushAll } from './autosave';

export type Row = { id: string; [key: string]: unknown };
export type PluginId = string;
export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean | number;
  description?: string;
  manifest?: Record<string, unknown>;
  permissions?: string[];
}
async function call<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isTauri())
    throw new Error('请通过 pnpm dev 启动 Islune 桌面程序。浏览器预览没有本地数据库权限。');
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw Object.assign(
      new Error(
        typeof error === 'string'
          ? error
          : (error as { message?: string })?.message || '操作失败，请重试',
      ),
      { code: (error as { code?: string })?.code },
    );
  }
}
export const surface = createSurfaceClient(call, flushAll);
// Surface requests are scoped to the active plugin by the host. Keep the shared adapter signature.
export const db = {
  transaction: (_pluginId: string, operations: import('@islune/plugin-sdk').DatabaseStep[]) =>
    surface.database<import('@islune/plugin-sdk').DatabaseReceipt[]>({
      operation: 'transaction',
      payload: { operations },
    }),
  select: (_pluginId: string, table: string, options: Record<string, unknown> = {}) =>
    surface.database<Row[]>({ operation: 'select', payload: { table, ...options } }),
  insert: (_pluginId: string, table: string, values: Record<string, unknown>) =>
    surface.database<Row>({ operation: 'insert', payload: { table, values } }),
  update: (
    _pluginId: string,
    table: string,
    id: string,
    values: Record<string, unknown>,
    expectedVersion?: number,
  ) =>
    surface.database<Row>({
      operation: 'update',
      payload: {
        table,
        where: { id },
        values,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      },
    }),
  remove: (_pluginId: string, table: string, id: string) =>
    surface.database<Row>({ operation: 'delete', payload: { table, where: { id } } }),
};
export const settings = {
  get: <T>(key: string) => surface.preferences.get<T | null>({ key }),
  set: (key: string, value: unknown) => surface.preferences.set({ key, value }),
};
export function text(row: Row, field: string, fallback = '') {
  return String(row[field] ?? fallback);
}
export function number(row: Row, field: string, fallback = 0) {
  return Number(row[field] ?? fallback);
}
export function jsonArray(row: Row, field: string): string[] {
  const value = row[field];
  return Array.isArray(value) ? value.map(String) : [];
}
