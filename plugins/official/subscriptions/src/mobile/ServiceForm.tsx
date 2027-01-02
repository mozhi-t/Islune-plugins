import { PhoneDateField } from '@islune/official-plugin-tools/phone';
import { useState } from 'react';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { Button, Disclosure, Field, Input, Select, Sheet, Switch, Textarea } from '@islune/ui';
import { NumberStepper } from '../../../../../packages/official-plugin-tools/src/desktop/components/NumberStepper';
import { AppIcon } from '../AppIcon';
import { appCategories, searchApps } from '../apps';
import { Search } from '../desktop/Search';
import { useRevealMore } from '../desktop/useRevealMore';
import { CustomCycle, Payment, SheetLifetime } from '../shared/Payment';
import {
  useServiceForm,
  type ServiceFormProps,
  type ServiceFormState,
} from '../shared/useServiceForm';

function ChooseService({ state }: { state: ServiceFormState }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const choices = searchApps(query, category);
  const { limit, more, hasMore, showMore } = useRevealMore(choices.length, 24);
  const custom = () => state.select(query.trim());
  return (
    <div className="phone-sub-picker">
      <div className="phone-sub-picker-head">
        {state.replacing && (
          <Button variant="ghost" aria-label="返回表单" onClick={() => state.setPicking(false)}>
            <ArrowLeft size={18} />
          </Button>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (choices.length === 1) state.select(choices[0].name, choices[0]);
            else if (!choices.length) custom();
          }}
        >
          <Search label="搜索应用" placeholder="搜索应用" value={query} onChange={setQuery} />
        </form>
      </div>
      <div className="phone-sub-picker-filter">
        <Select
          aria-label="应用分类"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">全部分类</option>
          {appCategories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Button variant="outline" onClick={custom}>
          <Plus size={16} />
          自定义
        </Button>
      </div>
      {choices.length === 0 && <p>没有匹配的应用</p>}
      <div className="phone-sub-apps">
        {choices.slice(0, limit).map((app) => (
          <Button
            variant="ghost"
            key={app.name}
            aria-pressed={state.selected?.name === app.name}
            onClick={() => state.select(app.name, app)}
          >
            <AppIcon name={app.name} size={38} />
            <span>{app.name}</span>
          </Button>
        ))}
      </div>
      {hasMore && (
        <Button ref={more} variant="ghost" onClick={showMore}>
          显示更多应用
        </Button>
      )}
    </div>
  );
}

function ServiceFields({ state: s }: { state: ServiceFormState }) {
  return (
    <form id={s.formId} className="phone-sub-fields" onSubmit={s.submit}>
      <Field label="服务名称">
        <div className="phone-sub-name">
          <Input
            aria-label="服务名称"
            ref={s.nameInput}
            value={s.name}
            required
            placeholder="输入订阅名称"
            onChange={(e) => s.setName(e.target.value)}
          />
          <Button
            variant="ghost"
            aria-label="更换应用"
            disabled={s.busy}
            onClick={() => {
              s.setReplacing(true);
              s.setPicking(true);
            }}
          >
            <AppIcon name={s.name || '订'} size={29} />
            <ChevronRight size={16} />
          </Button>
        </div>
      </Field>
      <div className="phone-sub-price-fields">
        <Payment state={s} />
      </div>
      <CustomCycle state={s} />
      <PhoneDateField
        label={s.renew ? '下次扣费日期' : '到期日期'}
        value={s.next}
        change={s.changeNext}
        required
      />
      <div className="phone-sub-renew">
        <label htmlFor="sub-auto">自动续费</label>
        <Switch
          id="sub-auto"
          aria-label="自动续费"
          checked={s.renew}
          onChange={(e) => s.setRenew(e.target.checked)}
        />
      </div>
      <NumberStepper
        label="提前提醒（天）"
        minValue={0}
        maxValue={365}
        value={s.reminder}
        onChange={s.setReminder}
        isDisabled={s.busy}
        isRequired
        commitBehavior="validate"
        validationBehavior="native"
      />
      <Disclosure
        className="phone-sub-extra"
        isExpanded={!!s.expanded}
        onExpandedChange={s.setExpanded}
      >
        <Disclosure.Heading>
          <Button ref={s.details} variant="ghost" slot="trigger">
            更多设置
            <Disclosure.Indicator />
          </Button>
        </Disclosure.Heading>
        <Disclosure.Content>
          {s.expanded !== undefined && (
            <Disclosure.Body>
              <div className="phone-sub-fields">
                <Field label="分类">
                  <Input
                    value={s.category}
                    placeholder="例如，视频娱乐"
                    onChange={(e) => s.setCategory(e.target.value)}
                  />
                </Field>
                <Field label="状态">
                  <Select value={s.status} onChange={(e) => s.setStatus(e.target.value)}>
                    <option value="active">有效</option>
                    <option value="trial">试用中</option>
                    <option value="paused">已暂停</option>
                    <option value="cancelled">已取消</option>
                  </Select>
                </Field>
                <PhoneDateField label="开始日期" value={s.start} change={s.setStart} />
                <PhoneDateField label="试用结束" value={s.trial} change={s.setTrial} />
                <PhoneDateField label="最晚取消日期" value={s.cancel} change={s.setCancel} />
                <Field label="备注">
                  <Textarea
                    value={s.notes}
                    rows={3}
                    placeholder="套餐或账号信息"
                    onChange={(e) => s.setNotes(e.target.value)}
                  />
                </Field>
              </div>
            </Disclosure.Body>
          )}
        </Disclosure.Content>
      </Disclosure>
    </form>
  );
}

export function PhoneServiceForm(props: ServiceFormProps) {
  const state = useServiceForm(props);
  const close = () => {
    if (state.saving.current) return;
    if (state.picking && state.replacing) state.setPicking(false);
    else props.onClose();
  };
  return (
    <Sheet
      placement="right"
      className="phone-form phone-sub-form"
      title={props.item ? '编辑订阅' : '添加订阅'}
      open={props.open}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      dismissable={!state.busy}
      footer={
        !state.picking && (
          <>
            {state.error && (
              <p className="error-text" role="alert">
                {state.error}
              </p>
            )}
            <Button disabled={state.busy} onClick={close}>
              取消
            </Button>
            <Button
              type="submit"
              form={state.formId}
              variant="primary"
              busy={state.busy}
              disabled={!state.name.trim()}
            >
              保存订阅
            </Button>
          </>
        )
      }
    >
      <SheetLifetime onExited={props.onExited} />
      {state.picking ? <ChooseService state={state} /> : <ServiceFields state={state} />}
    </Sheet>
  );
}
