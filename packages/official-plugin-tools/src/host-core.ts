type Pending = { resolve: (value: unknown) => void; reject: (reason: unknown) => void; timer: number };

const pending = new Map<string, Pending>();
let sequence = 0;

export const isTauri = () => typeof window !== 'undefined' && window.parent !== window;

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.type !== 'islune-plugin-response') return;
    const response = pending.get(event.data.id);
    if (!response) return;
    window.clearTimeout(response.timer);
    pending.delete(event.data.id);
    if (event.data.ok) response.resolve(event.data.value);
    else response.reject(event.data.error);
  });
}

export function invoke<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isTauri()) return Promise.reject({ message: '请在星序主界面中打开插件' });
  return new Promise<T>((resolve, reject) => {
    const id = String(++sequence);
    const timer = window.setTimeout(() => {
      pending.delete(id);
      reject({ message: '插件请求超时，请重试' });
    }, 300_000);
    pending.set(id, { resolve: (value) => resolve(value as T), reject, timer });
    window.parent.postMessage({ type: 'islune-plugin-request', id, command, args }, '*');
  });
}
