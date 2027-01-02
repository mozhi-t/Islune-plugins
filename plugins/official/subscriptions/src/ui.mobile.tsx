import * as widgets from './widgets';
import Page from './mobile/Subscriptions';
import { renderPlugin } from '@islune/official-plugin-tools/plugin-root';
import { PhoneSettings, type PluginSettingsSheetProps } from '@islune/official-plugin-tools/phone';

function SubscriptionSettings({ plugin, ...props }: PluginSettingsSheetProps) {
  // Both layouts use the same saved preference. Only the phone presents a stack.
  const settings = plugin.settings && {
    ...plugin.settings,
    groups: plugin.settings.groups.map((group) => ({
      ...group,
      options: group.options.map((option) =>
        option.key === 'defaultView' && option.type === 'select'
          ? {
              ...option,
              choices: option.choices.map((choice) =>
                choice.value === 'list' ? { ...choice, label: '堆叠' } : choice,
              ),
            }
          : option,
      ),
    })),
  };
  return <PhoneSettings {...props} plugin={{ ...plugin, settings }} />;
}

renderPlugin(Page, widgets, SubscriptionSettings);
