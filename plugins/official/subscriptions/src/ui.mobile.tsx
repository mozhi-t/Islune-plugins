import * as widgets from './widgets';
import Page from './mobile/Subscriptions';
import { renderPlugin } from '@islune/official-plugin-tools/plugin-root';
import { PhoneSettings } from '@islune/official-plugin-tools/phone';

renderPlugin(Page, widgets, PhoneSettings);
