import * as widgets from './widgets';
import Page from './desktop/NotesWorkspace';
import { NoteSettings } from './desktop/NoteSettings';
import { renderDesktopPlugin } from '@islune/official-plugin-tools/desktop-root';

renderDesktopPlugin(Page, widgets, NoteSettings);
