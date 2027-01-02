import { Checkbox } from '@islune/ui';
import { PhoneSettings, type PluginSettingsSheetProps } from '@islune/official-plugin-tools/phone';
import { NotePreferences, type SnapshotListProps } from '../shared/NotePreferences';

export function NoteSettings(props: PluginSettingsSheetProps) {
  return (
    <NotePreferences
      {...props}
      Panel={PhoneSettings}
      List={SnapshotList}
      className="phone-form phone-snapshots"
    />
  );
}

function SnapshotList({ rows, emptyLabel, selected, locked, toggle }: SnapshotListProps) {
  if (!rows.length) return <p className="muted">{emptyLabel}</p>;
  return (
    <ul aria-label="笔记历史快照" className="phone-snapshot-list">
      {rows.map((row) => (
        <li key={row.id}>
          <Checkbox
            checked={selected.has(row.id)}
            disabled={locked || (selected.size >= 2500 && !selected.has(row.id))}
            aria-label={`选择${row.title}`}
            onChange={(event) => toggle(row.id, event.target.checked)}
          >
            <span className="phone-snapshot-title">
              <strong>{row.title}</strong>
              <small>
                {row.count} 份快照 · {new Date(row.lastSnapshot).toLocaleString()}
              </small>
            </span>
          </Checkbox>
        </li>
      ))}
    </ul>
  );
}
