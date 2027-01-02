import { Checkbox, Table } from '@islune/ui';
import { NotePreferences, type SnapshotListProps } from '../shared/NotePreferences';
import {
  PluginSettingsPanel,
  type PluginSettingsSheetProps,
} from '../../../../../packages/official-plugin-tools/src/desktop/pages/plugins/PluginSettingsPanel';

export function NoteSettings(props: PluginSettingsSheetProps) {
  return <NotePreferences {...props} Panel={PluginSettingsPanel} List={SnapshotTable} />;
}

function SnapshotTable({ rows, emptyLabel, selected, locked, toggle }: SnapshotListProps) {
  return (
    <Table variant="secondary">
      <Table.ScrollContainer>
        <Table.Content aria-label="笔记历史快照">
          <Table.Header>
            <Table.Column isRowHeader>笔记</Table.Column>
            <Table.Column>快照数</Table.Column>
            <Table.Column>最近快照</Table.Column>
          </Table.Header>
          <Table.Body renderEmptyState={() => emptyLabel}>
            {rows.map((row) => (
              <Table.Row key={row.id} id={row.id}>
                <Table.Cell>
                  <Checkbox
                    checked={selected.has(row.id)}
                    disabled={locked || (selected.size >= 2500 && !selected.has(row.id))}
                    aria-label={`选择${row.title}`}
                    onChange={(event) => toggle(row.id, event.target.checked)}
                  >
                    {row.title}
                  </Checkbox>
                </Table.Cell>
                <Table.Cell>{row.count}</Table.Cell>
                <Table.Cell>{new Date(row.lastSnapshot).toLocaleString()}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
