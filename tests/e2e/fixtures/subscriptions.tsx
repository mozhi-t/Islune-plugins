import { renderDesktopPlugin } from '../../../packages/official-plugin-tools/src/desktop-root';
import Subscriptions from '../../../plugins/official/subscriptions/src/desktop/Subscriptions';
import * as widgets from '../../../plugins/official/subscriptions/src/widgets';

type Row = { id: string; [key: string]: unknown };
type Request = {
  operation: string;
  payload: {
    table: string;
    where?: { id: string };
    values?: Record<string, unknown>;
    offset?: number;
    limit?: number;
  };
};

// Persist across a reload in this tab only. No actual database or desktop bridge.
const tables: string[] = [];
const rateRequests: unknown[] = [];
Object.assign(window, {
  subscriptionTables: tables,
  rateRequests,
  __TAURI_INTERNALS__: {
    async invoke(command: string, { operation, payload }: Request) {
      if (command === 'plugin_settings_get')
        return JSON.parse(sessionStorage.getItem('defaults') ?? '{}');
      if (command === 'notification_send') return;
      if (command === 'service_request' && operation === 'exchangeRates.latest') {
        rateRequests.push(payload);
        if (sessionStorage.getItem('rates') === 'slow')
          await new Promise((resolve) => setTimeout(resolve, 170));
        if (sessionStorage.getItem('rates') === 'offline') throw new Error('离线');
        if (sessionStorage.getItem('rates') === 'missing') return {};
        const date = '2026-09-02';
        return {
          CNY: { rate: 7, date },
          EUR: { rate: 0.9, date },
          JPY: { rate: 150, date },
          KWD: { rate: 0.3, date },
          GBP: { rate: 0.8, date },
          HKD: { rate: 7.8, date },
        };
      }
      if (command !== 'database_request') throw new Error(`Unsupported command: ${command}`);
      tables.push(payload.table);
      if (payload.table !== 'services') throw new Error('只能访问订阅表');
      if (sessionStorage.getItem('deny') === operation) throw new Error('订阅权限已撤销');
      const rows: Row[] = JSON.parse(sessionStorage.getItem('services') ?? '[]');
      const { offset = 0, limit = 1000 } = payload;
      if (operation === 'select') return rows.slice(offset, offset + limit);
      const index = rows.findIndex((row) => row.id === payload.where?.id);
      if (operation !== 'insert' && index < 0) throw new Error('未找到订阅');
      let result: Row;
      if (operation === 'insert') {
        result = { id: crypto.randomUUID(), ...payload.values };
        rows.push(result);
      } else if (operation === 'update') {
        result = { ...rows[index], ...payload.values };
        rows[index] = result;
      } else if (operation === 'delete') {
        result = rows.splice(index, 1)[0];
      } else throw new Error(`Unknown operation: ${operation}`);
      sessionStorage.setItem('services', JSON.stringify(rows));
      return result;
    },
  },
});

renderDesktopPlugin(Subscriptions, widgets);
