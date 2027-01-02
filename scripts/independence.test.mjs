import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';

const { build } = createRequire(new URL('../packages/plugin-cli/package.json', import.meta.url))(
  'esbuild',
);
const root = path.resolve('plugins/official');
for (const dir of await readdir(root, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  test(dir.name + ' builds without other plugin sources', async () => {
    const own = path.join(root, dir.name);
    const manifest = JSON.parse(await readFile(path.join(own, 'manifest.json'), 'utf8'));
    const page = {
      notes: 'NotesWorkspace',
      fragments: 'Fragments',
      'task-list': 'TaskList',
      subscriptions: 'Subscriptions',
    }[dir.name];
    const entryPoints = [path.join(own, 'src/index.ts'), path.join(own, 'src/ui.tsx')];
    if (page) {
      assert.equal(manifest.entrypoints.mobileUi, 'ui/mobile.html');
      assert.notEqual(manifest.entrypoints.ui, manifest.entrypoints.mobileUi);
      const html = await readFile(path.join(own, manifest.entrypoints.mobileUi), 'utf8');
      for (const extension of ['js', 'css'])
        assert.ok(
          html.includes('plugin-ui.mobile.' + extension),
          dir.name + ' missing ' + extension,
        );
      entryPoints.push(path.join(own, 'src/ui.mobile.tsx'));
    }
    const result = await build({
      entryPoints,
      metafile: true,
      bundle: true,
      write: false,
      outdir: 'out',
      format: 'esm',
      jsx: 'automatic',
      logLevel: 'silent',
      plugins: [
        {
          name: 'single-plugin',
          setup(builder) {
            builder.onResolve({ filter: /.*/ }, ({ path: specifier }) => {
              if (
                specifier.endsWith('.css') ||
                (!specifier.startsWith('.') &&
                  !path.isAbsolute(specifier) &&
                  !specifier.startsWith('@islune/official-plugin-tools'))
              )
                return { external: true };
            });
            builder.onLoad({ filter: /.*/ }, ({ path: file }) => {
              if (file.startsWith(root + path.sep) && !file.startsWith(own + path.sep))
                throw new Error('Cross-plugin source import: ' + file);
            });
          },
        },
      ],
    });
    if (page) {
      // Check the code that survives tree shaking, including transitive imports.
      for (const [entry, kind, other] of [
        ['ui.js', 'desktop', 'mobile'],
        ['ui.mobile.js', 'mobile', 'desktop'],
      ]) {
        const bundle = Object.entries(result.metafile.outputs).find(
          ([output]) => path.basename(output) === entry,
        );
        assert.ok(bundle, entry + ' did not build');
        const sources = Object.keys(bundle[1].inputs).map((file) => path.resolve(file));
        assert.ok(sources.includes(path.join(own, 'src', kind, page + '.tsx')), entry);
        assert.ok(!sources.includes(path.join(own, 'src', other, page + '.tsx')), entry);
        const tools = path.resolve('packages/official-plugin-tools/src');
        const phone = path.join(tools, 'phone-settings.tsx');
        const desktop = path.join(tools, 'desktop/pages/plugins/PluginSettingsPanel.tsx');
        assert.ok(sources.includes(kind === 'mobile' ? phone : desktop), entry);
        assert.ok(!sources.includes(kind === 'mobile' ? desktop : phone), entry);
        if (kind === 'mobile' && dir.name === 'notes')
          assert.ok(!sources.includes(path.join(own, 'src/desktop/NoteMenus.tsx')));
      }
    }
  });
}

test('plugin code uses SDK capabilities and never selects another publisher package by ID', async () => {
  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const src = path.join(root, dir.name, 'src');
    const owner = JSON.parse(await readFile(path.join(root, dir.name, 'manifest.json'), 'utf8')).id;
    for (const file of await readdir(src, { recursive: true })) {
      if (!/\.tsx?$/.test(file) || file.endsWith('.test.ts')) continue;
      const code = await readFile(path.join(src, file), 'utf8');
      for (const match of code.matchAll(/['"](official\.[a-z][a-z0-9-]*)['"]/g))
        assert.equal(match[1], owner, file);
      assert.doesNotMatch(
        code,
        /['"](?:database_request|service_request|attachment_import|markdown_import|markdown_export|file_export|plugin_invoke)['"]/,
        file,
      );
    }
  }
});
