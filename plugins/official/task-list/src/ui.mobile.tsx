import * as widgets from './widgets';
import Page from './mobile/TaskList';
import { PhoneSettings, type PluginSettingsSheetProps } from '@islune/official-plugin-tools/phone';
import { confirmTaskCleanup } from './shared/confirmTaskCleanup';
import { renderPlugin } from '@islune/official-plugin-tools/plugin-root';

function TaskSettings(props: PluginSettingsSheetProps) {
  return <PhoneSettings {...props} confirmSave={confirmTaskCleanup} />;
}

renderPlugin(Page, widgets, TaskSettings);
