import { startTransition, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useReducedUiMotion } from '@islune/ui';
import {
  text,
  number,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { findApp, type AppPreset } from '../apps';
import { currencyDigits, parseMinor, validDay } from '../calculations';
import { type Subscription } from '../subscriptions';

export type ServiceFormProps = {
  item?: Subscription;
  defaults: Record<string, string | number | boolean>;
  today: string;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
};
export function useServiceForm({ item, defaults, today, open, onSave }: ServiceFormProps) {
  const row = item?.row ?? { id: '' };
  const [name, setName] = useState(item ? text(row, 'name') : '');
  const [category, setCategory] = useState(item ? text(row, 'category') : '');
  const originalCurrency = item?.currency ?? String(defaults.defaultCurrency ?? 'CNY');
  const originalMinor = item?.price_minor ?? 0;
  const originalAmount = originalMinor / 10 ** currencyDigits(originalCurrency);
  const [amount, setAmount] = useState(originalAmount);
  const [currency, setCurrency] = useState(originalCurrency);
  const digits = currencyDigits(currency);
  const [cycle, setCycle] = useState(
    item?.billing_cycle ?? String(defaults.defaultCycle ?? 'month'),
  );
  const [interval, setInterval] = useState(
    item?.billing_interval ?? Number(defaults.defaultInterval ?? 1),
  );
  // An unknown start is stored as ''. Filling it with today would change the
  // billing anchor and prevent edits to expired subscriptions.
  const [start, setStart] = useState(item?.start_date ?? '');
  const [next, changeNext] = useState(
    item?.auto_renew && item.active && !item.trial
      ? item.due || today
      : item?.next_billing_date || today,
  );
  const [reminder, setReminder] = useState(
    number(row, 'reminder_days', Number(defaults.defaultReminderDays ?? 3)),
  );
  const [renew, setRenew] = useState(item ? !!item.auto_renew : defaults.defaultAutoRenew === true);
  const [status, setStatus] = useState(
    item?.status === 'trial' && !item.trial ? 'active' : (item?.status ?? 'active'),
  );
  const [trial, setTrial] = useState(item?.trial_end_date ?? '');
  const [cancel, setCancel] = useState(text(row, 'cancel_before_date'));
  const [notes, setNotes] = useState(text(row, 'notes'));
  const [error, setError] = useState('');
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(!item);
  const [replacing, setReplacing] = useState(false);
  const [featured, setFeatured] = useState(!!(item && findApp(item.name)));
  // Defer the optional date fields until first use. Keep them mounted during collapse.
  const [expanded, setExpanded] = useState<boolean>();
  const [customCycle, setCustomCycle] = useState(
    interval !== 1 && !(interval === 3 && cycle === 'month'),
  );
  const selected = findApp(name);
  const formId = useId();
  const amountInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const details = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedUiMotion();
  // Let HeroUI engage the focus trap and start the slide before mounting form controls.
  const [ready, setReady] = useState(reduceMotion);
  useEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => startTransition(() => setReady(true)));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  useEffect(() => {
    const trigger = details.current;
    const body = trigger?.closest<HTMLElement>('[data-slot="sheet-body"]');
    if (!trigger || !body || !expanded || !open) return;
    // Scroll only the form body. Scrolling an ancestor would swipe the bottom sheet away.
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      const content = trigger
        .closest('[data-slot="disclosure"]')
        ?.querySelector('[data-slot="disclosure-content"]');
      await Promise.allSettled(
        (content?.getAnimations() ?? []).map((animation) => animation.finished),
      );
      if (cancelled || !trigger.isConnected || body.scrollHeight <= body.clientHeight) return;
      // A fast keyboard user may already have moved to a field during expansion.
      if (content?.contains(document.activeElement)) return;
      const offset = trigger.getBoundingClientRect().top - body.getBoundingClientRect().top;
      body.scrollTo({
        top: body.scrollTop + offset - 8,
        behavior: reduceMotion ? 'instant' : 'smooth',
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [expanded, open, reduceMotion]);

  const focusAfterPick = useRef(false);
  useEffect(() => {
    if (picking || !focusAfterPick.current) return;
    focusAfterPick.current = false;
    const input = name ? amountInput.current : nameInput.current;
    input?.focus({ preventScroll: true });
    input?.select();
  }, [picking, name]);
  function select(value: string, app?: AppPreset) {
    focusAfterPick.current = true;
    startTransition(() => {
      setFeatured(!!app);
      setName(value);
      setCategory(app?.category ?? '');
      setPicking(false);
    });
  }
  function changeCycle(value: string) {
    setCustomCycle(value === 'custom');
    if (value === 'custom') return;
    setCycle(value === 'quarter' ? 'month' : value);
    setInterval(value === 'quarter' ? 3 : 1);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current || !name.trim()) return;
    setError('');
    saving.current = true;
    // Local saves usually finish in a frame. Only mount a spinner for slow writes.
    const pending = window.setTimeout(() => setBusy(true), 150);
    try {
      if (!Number.isInteger(interval) || interval < 1 || interval > 120)
        throw new Error('计费间隔须为 1 到 120 之间的整数。');
      function invalidDetail(message: string): never {
        setExpanded(true);
        throw new Error(message);
      }
      if (!Number.isInteger(reminder) || reminder < 0 || reminder > 365)
        invalidDetail('提前提醒天数须为 0 到 365 之间的整数。');
      if (!validDay(next)) throw new Error(renew ? '请选择下次扣费日期。' : '请选择到期日期。');
      if (start && !validDay(start)) invalidDetail('请检查开始日期。');
      if (start && next < start)
        invalidDetail(renew ? '下次扣费日期不能早于开始日期。' : '到期日期不能早于开始日期。');
      if (trial && !validDay(trial)) invalidDetail('请检查试用结束日期。');
      if (trial && start && trial < start) invalidDetail('试用结束日期不能早于开始日期。');
      if (trial && trial > next)
        invalidDetail(
          renew ? '试用结束日期不能晚于下次扣费日期。' : '试用结束日期不能晚于到期日期。',
        );
      const minor =
        currency === originalCurrency && amount === originalAmount
          ? originalMinor
          : parseMinor(amount.toFixed(digits), currency);
      // The displayed September 30 can be the projected occurrence of an August 31
      // schedule. Saving just the price must not move October's renewal to the 30th.
      const keepAnchor =
        item?.auto_renew &&
        renew &&
        next === item.due &&
        start === item.start_date &&
        cycle === item.billing_cycle &&
        interval === item.billing_interval &&
        (cycle === 'month' || cycle === 'year') &&
        item.next_billing_date.slice(-2) > next.slice(-2);
      await onSave({
        name: name.trim(),
        category: category.trim(),
        currency,
        price_minor: minor,
        billing_cycle: cycle,
        billing_interval: interval,
        start_date: start,
        next_billing_date: keepAnchor ? item.next_billing_date : next,
        auto_renew: renew ? 1 : 0,
        status,
        trial_end_date: trial || (status === 'trial' ? next : null),
        cancel_before_date: cancel || null,
        reminder_days: reminder,
        reminder_policy: { days: reminder },
        notes: notes.trim(),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      window.clearTimeout(pending);
      saving.current = false;
      setBusy(false);
    }
  }
  return {
    name,
    setName,
    category,
    setCategory,
    originalCurrency,
    amount,
    setAmount,
    currency,
    setCurrency,
    digits,
    cycle,
    setCycle,
    interval,
    setInterval,
    start,
    setStart,
    next,
    changeNext,
    reminder,
    setReminder,
    renew,
    setRenew,
    status,
    setStatus,
    trial,
    setTrial,
    cancel,
    setCancel,
    notes,
    setNotes,
    error,
    saving,
    busy,
    picking,
    setPicking,
    replacing,
    setReplacing,
    featured,
    expanded,
    setExpanded,
    customCycle,
    selected,
    formId,
    amountInput,
    nameInput,
    details,
    ready,
    select,
    changeCycle,
    submit,
  };
}
export type ServiceFormState = ReturnType<typeof useServiceForm>;
