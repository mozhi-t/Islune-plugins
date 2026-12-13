type TestHost = {
  invoke: (command: string, args: Record<string, unknown>) => Promise<unknown>;
};

const mockHost = () => (window as Window & { __TAURI_INTERNALS__?: TestHost }).__TAURI_INTERNALS__;

export function isTauri() {
  return Boolean(mockHost());
}

export async function invoke<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  const host = mockHost();
  if (!host) throw new Error('This plugin fixture has no mock host');
  return (await host.invoke(command, args)) as T;
}
