import { Button, Sheet } from '@islune/ui';
import {
  PluginSettingsEditor,
  type PluginSettingsProps,
  type SettingsFrameProps,
} from './plugin-settings';

export function PhoneSettings(props: PluginSettingsProps) {
  return <PluginSettingsEditor {...props} frame={PhoneSettingsFrame} />;
}

function PhoneSettingsFrame({
  title,
  open,
  close,
  save,
  hasValues,
  saving,
  ready,
  dirty,
  status,
  failed,
  children,
}: SettingsFrameProps) {
  return (
    <Sheet
      className="phone-form phone-settings"
      placement="right"
      title={title}
      open={open}
      dismissable={!saving}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      footer={
        hasValues && (
          <>
            <span role="status" data-error={failed}>
              {status}
            </span>
            <Button variant="outline" disabled={saving} onClick={close}>
              {dirty ? '取消' : '关闭'}
            </Button>
            <Button
              variant="outline"
              outlineTone="accent"
              busy={saving}
              disabled={!ready || !dirty}
              onClick={() => void save()}
            >
              保存
            </Button>
          </>
        )
      }
    >
      {children}
    </Sheet>
  );
}
