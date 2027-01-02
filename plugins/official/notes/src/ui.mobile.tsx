import * as widgets from './widgets';
import Page from './mobile/NotesWorkspace';
import { NoteSettings } from './mobile/NoteSettings';
import { renderPlugin } from '@islune/official-plugin-tools/plugin-root';

renderPlugin(Page, widgets, NoteSettings);
