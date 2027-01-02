import { CalendarPlus, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { FloatingMenu, FloatingMenuItem, FloatingMenuSeparator } from '@islune/ui';

import type { SubscriptionState } from './useSubscriptionPage';
export function SubscriptionActions({ state }: { state: SubscriptionState }) {
  const { menu, actionItem, setMenu, canPause, edit, remove, renew, records, notify } = state;
  return (
    <FloatingMenu
      open={!!menu}
      anchor={menu?.anchor ?? null}
      placement={menu?.placement}
      label="管理订阅"
      onOpenChange={(open) => {
        if (!open) setMenu(undefined);
      }}
    >
      {actionItem && (
        <>
          <FloatingMenuItem onSelect={() => edit(actionItem)}>
            <Pencil />
            编辑订阅
          </FloatingMenuItem>
          {canPause && !actionItem.auto_renew && (
            <FloatingMenuItem onSelect={() => void renew(actionItem)}>
              <CalendarPlus />
              续订一个周期
            </FloatingMenuItem>
          )}
          <FloatingMenuItem
            onSelect={() =>
              records.update.mutate(
                { id: actionItem.id, values: { status: canPause ? 'paused' : 'active' } },
                { onSuccess: () => notify(canPause ? '订阅已暂停' : '订阅已恢复') },
              )
            }
          >
            {canPause ? <Pause /> : <Play />}
            {canPause ? '暂停订阅' : '恢复订阅'}
          </FloatingMenuItem>
          <FloatingMenuSeparator />
          <FloatingMenuItem className="sub-remove" onSelect={() => void remove(actionItem)}>
            <Trash2 />
            删除订阅
          </FloatingMenuItem>
        </>
      )}
    </FloatingMenu>
  );
}
