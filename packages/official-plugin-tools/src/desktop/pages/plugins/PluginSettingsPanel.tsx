import { Button, Sheet } from '@islune/ui';
import {
  PluginSettingsEditor,
  type PluginSettingsProps,
  type SettingsFrameProps,
} from '../../../plugin-settings';

export { type PluginSettingsSheetProps } from '../../../plugin-settings';

export function PluginSettingsPanel(props: PluginSettingsProps) {
  return <PluginSettingsEditor {...props} frame={DesktopSettingsFrame} />;
}

function DesktopSettingsFrame({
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
      closeButtonVariant="outline"
      placement="right"
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={title}
      className="plugin-settings-sheet"
      footer={
        hasValues && (
          <>
            <span className="plugin-settings-save-status" role="status" data-error={failed}>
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
