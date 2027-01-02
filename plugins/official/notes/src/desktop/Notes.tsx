import { memo } from 'react';
import {
  NoteEditor as DocumentEditor,
  type NoteEditorProps,
  type NoteHeaderProps,
} from '../shared/NoteEditor';
import { NoteMenus } from './NoteMenus';
import { trackNoteTitle } from './note-header';
export { default } from './NotesWorkspace';

function DesktopHeader({ navigation, breadcrumb, actions, title }: NoteHeaderProps) {
  return (
    <div className="notes-fixed-header" ref={trackNoteTitle}>
      <div className="notes-topbar-row">
        <div className="notes-editor-topbar">
          {navigation}
          {breadcrumb}
          {actions}
        </div>
      </div>
      <div className="notes-title-row">{title}</div>
    </div>
  );
}

export const NoteEditor = memo(function NoteEditor(props: NoteEditorProps) {
  return <DocumentEditor {...props} Header={DesktopHeader} Tools={NoteMenus} />;
});
