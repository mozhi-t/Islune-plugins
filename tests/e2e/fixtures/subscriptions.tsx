import { renderDesktopPlugin } from '../../../packages/official-plugin-tools/src/desktop-root';
import Subscriptions from '../../../plugins/official/subscriptions/src/desktop/Subscriptions';
import * as widgets from '../../../plugins/official/subscriptions/src/widgets';

import './subscriptions-data';
renderDesktopPlugin(Subscriptions, widgets);
