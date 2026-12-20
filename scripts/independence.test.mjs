import { test } from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readdir } from 'node:fs/promises';

const { build } = createRequire(new URL('../packages/plugin-cli/package.json', import.meta.url))(
  'esbuild',
);
const root = path.resolve('plugins/official');
for (const dir of await readdir(root, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  test(dir.name + ' builds without other plugin sources', async () => {
    const own = path.join(root, dir.name);
    await build({
      entryPoints: [path.join(own, 'src/index.ts'), path.join(own, 'src/ui.tsx')],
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
  });
}
