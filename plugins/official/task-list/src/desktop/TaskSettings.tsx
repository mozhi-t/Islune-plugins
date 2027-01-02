import { confirmTaskCleanup } from '../shared/confirmTaskCleanup';
import {
  PluginSettingsPanel,
  type PluginSettingsSheetProps,
} from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/PluginSettingsPanel';

export function TaskSettings(props: PluginSettingsSheetProps) {
  return <PluginSettingsPanel {...props} confirmSave={confirmTaskCleanup} />;
}
