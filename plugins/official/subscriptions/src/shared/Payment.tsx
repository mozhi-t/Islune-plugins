import { useEffect } from 'react';
import { Field, FormGrid, Select } from '@islune/ui';
import { NumberStepper } from '../../../../../packages/official-plugin-tools/src/desktop/components/NumberStepper';
import { currencies, cycles } from '../subscriptions';

import type { ServiceFormState } from './useServiceForm';
export function SheetLifetime({ onExited }: { onExited: () => void }) {
  useEffect(() => onExited, [onExited]);
  return null;
}

export function Payment({ state }: { state: ServiceFormState }) {
  const {
    digits,
    amountInput,
    amount,
    setAmount,
    busy,
    currency,
    setCurrency,
    originalCurrency,
    customCycle,
    interval,
    cycle,
    changeCycle,
  } = state;
  return (
    <>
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
    </>
  );
}
export function CustomCycle({ state }: { state: ServiceFormState }) {
  const { customCycle, interval, setInterval, cycle, setCycle, busy } = state;
  return (
    <>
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
    </>
  );
}
