import { fileURLToPath } from 'node:url';
import { buildPluginUI as build } from '../../../packages/plugin-cli/src/ui-build.mjs';

export function buildPluginUI(directory, id, manifest) {
  const mockHost = fileURLToPath(new URL('./host-core.ts', import.meta.url));
  return build(directory, manifest ?? { id, entrypoints: { ui: 'ui/index.html' } }, {
    aliases: { '@islune/official-plugin-tools/host-core': mockHost },
  });
}
