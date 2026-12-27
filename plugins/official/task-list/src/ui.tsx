import * as widgets from './widgets';
import Page from './desktop/TaskList';
import { TaskSettings } from './desktop/TaskSettings';
import { renderDesktopPlugin } from '@islune/official-plugin-tools/desktop-root';

renderDesktopPlugin(Page, widgets, TaskSettings);
