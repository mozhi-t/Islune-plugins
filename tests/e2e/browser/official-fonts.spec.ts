import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginUI } from '../fixtures/build-fixture.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const desktopRoot = join(root, 'packages/official-plugin-tools/src/desktop-root.tsx').replaceAll(
  '\\',
  '/',
);
const fontSources = new URL('../../../packages/ui/src/fonts/', import.meta.url);
const fontRoute = '**/islune-host/fonts/**';
let directory: string;

test.beforeAll(async () => {
  test.setTimeout(120_000);
  directory = await mkdtemp(join(root, '.test-runtime/official-fonts-'));
  await mkdir(join(directory, 'src'));
  await writeFile(
    join(directory, 'src/ui.tsx'),
    `import { renderDesktopPlugin } from ${JSON.stringify(desktopRoot)};
    renderDesktopPlugin(() => <h1>星序 Islune</h1>);`,
  );
  await buildPluginUI(directory, 'official.fragments');
});

test.beforeEach(async ({ page }) => {
  await page.route('**/official-fonts/index.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'",
      },
      body: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
      <link rel="stylesheet" href="./plugin-ui.css"></head>
      <body><div id="root"></div><script type="module" src="./plugin-ui.js"></script></body></html>`,
    }),
  );
  for (const file of ['plugin-ui.js', 'plugin-ui.css']) {
    await page.route(`**/official-fonts/${file}`, (route) =>
      route.fulfill({ path: join(directory, 'ui', file) }),
    );
  }
});

test('waits for the built-in fonts before the first plugin render', async ({ page }) => {
  const unblockFont = Promise.withResolvers<void>();
  const fontRequested = page.waitForRequest('**/HarmonyOS_Sans_SC_Regular.ttf');
  await page.route(fontRoute, async (route) => {
    const filename = new URL(route.request().url()).pathname.split('/islune-host/fonts/')[1];
    if (filename.endsWith('/HarmonyOS_Sans_SC_Regular.ttf')) await unblockFont.promise;
    await route.fulfill({ path: fileURLToPath(new URL(filename, fontSources)) });
  });

  try {
    await page.goto('/official-fonts/index.html', { waitUntil: 'domcontentloaded' });
    await fontRequested;
    await expect(page.locator('#root')).toBeEmpty();
  } finally {
    unblockFont.resolve();
  }

  const heading = page.getByRole('heading', { name: '星序 Islune' });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS('font-family', /^"HarmonyOS Sans", "HarmonyOS Sans SC"/);
  const fontStates = await page.evaluate(() => Array.from(document.fonts, (font) => font.status));
  expect(fontStates).toEqual(Array(9).fill('loaded'));
});

test('can open on hosts without the shared stylesheet', async ({ page }) => {
  await page.route(fontRoute, (route) => route.fulfill({ status: 404 }));
  await page.goto('/official-fonts/index.html');
  await expect(page.getByRole('heading', { name: '星序 Islune' })).toBeVisible();
});
