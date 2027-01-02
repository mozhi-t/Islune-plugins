import type { ComponentType } from 'react';
import { renderPlugin, type Widgets } from './plugin-root';
import {
  PluginSettingsPanel,
  type PluginSettingsSheetProps,
} from './desktop/pages/plugins/PluginSettingsPanel';

export function renderDesktopPlugin(
  Page: ComponentType,
  widgets: Widgets,
  Settings: ComponentType<PluginSettingsSheetProps> = PluginSettingsPanel,
) {
  renderPlugin(Page, widgets, Settings);
}
