import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Sheet,
  Disclosure,
  Field,
  FormGrid,
  I18nProvider,
  Input,
  Label,
  parseDate,
  Select,
  Switch,
  Textarea,
  useReducedUiMotion,
} from '@islune/ui';
import { ChevronRight, X } from 'lucide-react';
import { NumberStepper } from '../../../../../packages/official-plugin-tools/src/desktop/components/NumberStepper';
import {
  text,
  number,
} from '../../../../../packages/official-plugin-tools/src/desktop/services/core';
import { AppIcon, brandStyle } from '../AppIcon';
import { findApp, type AppPreset } from '../apps';
import { currencyDigits, parseMinor, validDay } from '../calculations';
import { currencies, cycles, type Subscription } from '../subscriptions';
import { AppPicker } from './AppPicker';

const DateInput = memo(function DateInput({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <DatePicker
      className="sub-date-picker"
      value={validDay(value) ? parseDate(value) : null}
      onChange={(date) => onChange(date?.toString() ?? '')}
      isRequired={required}
      validationBehavior="native"
    >
      <Label>{label}</Label>
      <DateField.Group fullWidth variant="secondary">
        <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
        <DateField.Suffix>
          {!required && value && (
            <Button
              slot={null}
              variant="ghost"
              isIconOnly
              aria-label={`清空${label}`}
              onClick={() => onChange('')}
            >
              <X size={14} />
            </Button>
          )}
          <DatePicker.Trigger aria-label={`选择${label}`}>
            <DatePicker.TriggerIndicator />
          </DatePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
      <DatePicker.Popover>
        <Calendar aria-label={label}>
          <Calendar.Header>
            <Calendar.Heading />
            <Calendar.NavButton slot="previous" aria-label="上个月" />
            <Calendar.NavButton slot="next" aria-label="下个月" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </DatePicker.Popover>
    </DatePicker>
  );
});

// HeroUI keeps the sheet body mounted during exit, including for swipe dismissal.
function SheetLifetime({ onExited }: { onExited: () => void }) {
  useEffect(() => onExited, [onExited]);
  return null;
}

export const ServiceForm = memo(function ServiceForm({
  item,
  defaults,
  today,
  open,
  onClose,
  onExited,
  onSave,
}: {
  item?: Subscription;
  defaults: Record<string, string | number | boolean>;
  today: string;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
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
  const [start, setStart] = useState(item?.start_date || today);
  const [next, setNext] = useState(
    item?.auto_renew && item.active && !item.trial
      ? item.due || today
      : item?.next_billing_date || today,
  );
  const changeNext = useCallback(
    (value: string) => {
      if (!item && value && value < today)
        setStart((current) => (current === today ? value : current));
      setNext(value);
    },
    [item, today],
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
      if (!validDay(start) || !validDay(next) || next < start)
        invalidDetail('请检查开始日期，续费或到期日期不能早于开始日期。');
      if (trial && (trial < start || trial > next))
        invalidDetail('试用结束日期应在开始日期和下次续费或到期日期之间。');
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
  return (
    <I18nProvider locale="zh-CN">
      <Sheet
        open={open}
        placement="bottom"
        className={item ? 'sub-sheet' : 'sub-sheet sub-sheet-add'}
        onOpenChange={(value) => {
          if (!value && !saving.current) onClose();
        }}
        title={item ? '编辑订阅' : '添加订阅'}
        dismissable={!busy}
        footer={
          ready &&
          !picking && (
            <>
              {error && (
                <p className="sub-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                onClick={() => {
                  if (!saving.current) onClose();
                }}
                disabled={busy}
              >
                取消
              </Button>
              <Button
                type="submit"
                form={formId}
                variant="primary"
                busy={busy}
                disabled={!name.trim()}
              >
                保存订阅
              </Button>
            </>
          )
        }
      >
        <SheetLifetime onExited={onExited} />
        {!ready ? null : picking ? (
          <AppPicker
            selected={selected}
            onSelect={select}
            onBack={replacing ? () => setPicking(false) : undefined}
          />
        ) : (
          <form className="sub-form" id={formId} onSubmit={submit}>
            <div
              className="sub-name-row"
              data-preset={featured || undefined}
              style={featured ? brandStyle(name) : undefined}
            >
              <Field label="服务名称">
                <div className="sub-name-input">
                  <AppIcon
                    key={selected?.name ?? 'custom'}
                    name={name || '订'}
                    size={featured ? 42 : 26}
                  />
                  <Input
                    ref={nameInput}
                    value={name}
                    title={featured ? name : undefined}
                    required
                    placeholder="输入订阅名称"
                    onChange={(e) => setName(e.target.value)}
                  />
                  {featured && <small>{category.trim() || '未分类'}</small>}
                </div>
              </Field>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (expanded) setExpanded(false);
                  setReplacing(true);
                  setPicking(true);
                }}
              >
                更换应用
                <ChevronRight size={15} />
              </Button>
            </div>
            <div className="sub-payment-row">
              <NumberStepper
                label="费用"
                minValue={0}
                maxValue={Number.MAX_SAFE_INTEGER / 10 ** digits}
                inputProps={{ ref: amountInput }}
                step={10 ** -digits}
                formatOptions={{ minimumFractionDigits: digits, maximumFractionDigits: digits }}
                value={amount}
                onChange={setAmount}
                isDisabled={busy}
                isRequired
                commitBehavior="validate"
                validationBehavior="native"
              />
              <Field label="币种">
                <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {[...new Set([...currencies, originalCurrency])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="计费周期">
                <Select
                  value={customCycle ? 'custom' : interval === 3 ? 'quarter' : cycle}
                  onChange={(e) => changeCycle(e.target.value)}
                >
                  <option value="month">每月</option>
                  <option value="quarter">每季</option>
                  <option value="year">每年</option>
                  <option value="week">每周</option>
                  <option value="day">每天</option>
                  <option value="custom">自定义</option>
                </Select>
              </Field>
            </div>
            {customCycle && (
              <FormGrid>
                <NumberStepper
                  label="每隔几个周期"
                  minValue={1}
                  maxValue={120}
                  value={interval}
                  onChange={setInterval}
                  isDisabled={busy}
                  isRequired
                  commitBehavior="validate"
                  validationBehavior="native"
                />
                <Field label="周期单位">
                  <Select value={cycle} onChange={(e) => setCycle(e.target.value)}>
                    {Object.entries(cycles).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </FormGrid>
            )}
            <div className="sub-renew-row">
              <DateInput
                label={renew ? '下次扣费日期' : '到期日期'}
                value={next}
                onChange={changeNext}
                required
              />
              <Field label="自动续费">
                <Switch checked={renew} onChange={(e) => setRenew(e.target.checked)} />
              </Field>
            </div>
            <Disclosure
              className="sub-extra"
              isExpanded={!!expanded}
              onExpandedChange={(value) => startTransition(() => setExpanded(value))}
            >
              <Disclosure.Heading>
                <Button ref={details} slot="trigger" variant="ghost">
                  更多设置
                  <Disclosure.Indicator />
                </Button>
              </Disclosure.Heading>
              <Disclosure.Content>
                {expanded !== undefined && (
                  <Disclosure.Body>
                    <FormGrid>
                      <Field label="分类">
                        <Input
                          value={category}
                          placeholder="例如，视频娱乐"
                          onChange={(e) => setCategory(e.target.value)}
                        />
                      </Field>
                      <NumberStepper
                        label="提前提醒（天）"
                        minValue={0}
                        maxValue={365}
                        value={reminder}
                        onChange={setReminder}
                        isDisabled={busy}
                        isRequired
                        commitBehavior="validate"
                        validationBehavior="native"
                      />
                      <Field label="状态">
                        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                          <option value="active">有效</option>
                          <option value="trial">试用中</option>
                          <option value="paused">已暂停</option>
                          <option value="cancelled">已取消</option>
                        </Select>
                      </Field>
                      <DateInput label="开始日期" value={start} onChange={setStart} required />
                      <DateInput label="试用结束" value={trial} onChange={setTrial} />
                      <DateInput label="最晚取消日期" value={cancel} onChange={setCancel} />
                    </FormGrid>
                    <Field label="备注">
                      <Textarea
                        value={notes}
                        rows={2}
                        placeholder="套餐或账号信息"
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </Field>
                  </Disclosure.Body>
                )}
              </Disclosure.Content>
            </Disclosure>
          </form>
        )}
      </Sheet>
    </I18nProvider>
  );
});
