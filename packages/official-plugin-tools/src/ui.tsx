import { useEffect, useState, type FormEvent } from 'react';
import { Button, Empty, Input } from '@islune/ui';

type Host = { invoke: <T>(entrypoint: string, payload?: object) => Promise<T> };
type Row = Record<string, unknown> & { id: string };

export function RecordPanel({ title, field }: { title: string; field: string }) {
  const host = (window as Window & { IsluneHost?: Host }).IsluneHost;
  const [rows, setRows] = useState<Row[]>();
  const [selected, setSelected] = useState<string>();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    host?.invoke<Row[]>('list_records').then(
      (result) => { if (active) setRows(result); },
      (failure) => { if (active) setError(String(failure)); },
    );
    return () => { active = false; };
  }, [host]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!value.trim() || !host) return;
    setBusy(true);
    setError('');
    try {
      await host.invoke('save_record', { id: selected, value });
      setRows(await host.invoke('list_records'));
      setSelected(undefined);
      setValue('');
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }

  return <main className="record-panel">
    <h1>{title}</h1>
    {!host ? <Empty title="请在 Islune 中打开此插件" /> : <>
      <form onSubmit={submit}>
        <label>
          {selected ? '编辑记录' : '新建记录'}
          <Input value={value} onChange={(event) => setValue(event.target.value)} required />
        </label>
        <Button type="submit" disabled={busy || !value.trim()}>保存</Button>
        {selected && <Button variant="ghost" onClick={() => { setSelected(undefined); setValue(''); }}>取消</Button>}
      </form>
      {error && <p role="alert">{error}</p>}
      {rows ? rows.length ? <ul>{rows.map((row) => <li key={row.id}><Button variant="ghost" onClick={() => {
        setSelected(row.id);
        setValue(String(row[field] ?? ''));
      }}>{String(row[field] || '未命名')}</Button></li>)}</ul> : <Empty title="暂无记录" /> : <p role="status">正在读取记录…</p>}
    </>}
  </main>;
}
