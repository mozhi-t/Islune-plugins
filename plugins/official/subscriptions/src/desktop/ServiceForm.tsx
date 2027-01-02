import { memo, startTransition } from 'react';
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
} from '@islune/ui';
import { ChevronRight, X } from 'lucide-react';
import { NumberStepper } from '../../../../../packages/official-plugin-tools/src/desktop/components/NumberStepper';
import { AppIcon, brandStyle } from '../AppIcon';
import { validDay } from '../calculations';
import { AppPicker } from './AppPicker';

import { type ServiceFormProps, useServiceForm } from '../shared/useServiceForm';
import { SheetLifetime, Payment, CustomCycle } from '../shared/Payment';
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

export const ServiceForm = memo(function ServiceForm(props: ServiceFormProps) {
  const { item, open, onClose, onExited } = props;
  const state = useServiceForm(props);
  const {
    name,
    setName,
    category,
    setCategory,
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
    selected,
    formId,
    nameInput,
    details,
    ready,
    select,
    submit,
  } = state;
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
              <Payment state={state} />
            </div>
            <CustomCycle state={state} />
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
                      <DateInput label="开始日期" value={start} onChange={setStart} />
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
