import * as widgets from './widgets';
import Page from './mobile/Fragments';
import { renderPlugin } from '@islune/official-plugin-tools/plugin-root';
import { PhoneSettings, type PluginSettingsSheetProps } from '@islune/official-plugin-tools/phone';

function FragmentSettings({ plugin, ...props }: PluginSettingsSheetProps) {
  // Keep the desktop keyboard preference intact when editing options on Android.
  const settings = plugin.settings && {
    ...plugin.settings,
    groups: plugin.settings.groups.map((group) => ({
      ...group,
      options: group.options.filter((option) => option.key !== 'submitShortcut'),
    })),
  };
  return <PhoneSettings {...props} plugin={{ ...plugin, settings }} />;
}

renderPlugin(Page, widgets, FragmentSettings);
