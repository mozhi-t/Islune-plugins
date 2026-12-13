import { expect, test, type Locator } from '@playwright/test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginUI } from '../fixtures/build-fixture.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
let directory: string;
test.beforeAll(async () => {
  directory = await mkdtemp(join(root, '.test-runtime/subscriptions-'));
  await mkdir(join(directory, 'src'));
  const fixture = join(root, 'tests/e2e/fixtures/subscriptions.tsx').replaceAll('\\', '/');
  await writeFile(join(directory, 'src/ui.tsx'), `import ${JSON.stringify(fixture)};`);
  await buildPluginUI(directory, 'official.subscriptions');
});
test.beforeEach(async ({ page }) => {
  await page.route('**/subscriptions', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/plugin-ui.css"><div id="root"></div><script type="module" src="/plugin-ui.js"></script>',
  }));
  await page.route(/\/plugin-ui\.(js|css)$/, async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    await route.fulfill({
      body: await readFile(join(directory, 'ui', name)),
      contentType: name.endsWith('.js') ? 'text/javascript' : 'text/css',
    });
  });
});

test('subscription inputs keep labels, focus and input styling', async ({ page }) => {
  await page.goto('/subscriptions');
  await page
    .getByRole('toolbar', { name: '订阅与开销操作', exact: true })
    .getByRole('button', { name: '添加订阅', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅', exact: true });
  const name = dialog.getByRole('textbox', { name: '服务名称', exact: true });
  await dialog.getByRole('textbox', { name: '分类', exact: true }).focus();
  await dialog
    .locator('label')
    .filter({ hasText: /^服务名称$/ })
    .click();
  await expect(name).toBeFocused();
  await name.fill('共享输入框');
  await expect(name).toHaveValue('共享输入框');
  await expect(name).toHaveAttribute('data-slot', 'input');
  await expect(name).toHaveClass(/input--secondary/);
  await expect(name).toHaveCSS('border-radius', '12px');
  await mkdir('.test-runtime/ui', { recursive: true });
  await page.screenshot({
    path: '.test-runtime/ui/unified-subscription-form.png',
    animations: 'disabled',
  });
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(dialog).toHaveCSS('border-top-width', '1px');
});

test('subscription steppers enforce cycle bounds and match the currency precision', async ({
  page,
}) => {
  await page.goto('/subscriptions');
  await page
    .getByRole('toolbar', { name: '订阅与开销操作' })
    .getByRole('button', { name: '添加订阅' })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅' });
  const amount = page.getByRole('textbox', { name: '费用', exact: true });
  const amountField = dialog.locator('[data-slot="number-field"]').filter({ has: amount });
  const increment = amountField.locator('[slot="increment"]');
  const decrement = amountField.locator('[slot="decrement"]');
  await expect(decrement).toBeDisabled();
  await increment.click();
  await expect(amount).toHaveValue('0.01');
  await dialog.getByRole('button', { name: '币种' }).click();
  await page.getByRole('option', { name: 'KWD', exact: true }).click();
  await increment.click();
  await expect(amount).toHaveValue('0.011');

  const interval = page.getByRole('textbox', { name: '每隔几个周期' });
  await interval.fill('121');
  await interval.press('Tab');
  await expect
    .poll(() => interval.evaluate((input: HTMLInputElement) => input.validity.valid))
    .toBe(false);
  await interval.fill('120');
  await interval.press('Tab');
  await expect
    .poll(() => interval.evaluate((input: HTMLInputElement) => input.validity.valid))
    .toBe(true);
  const intervalField = dialog.locator('[data-slot="number-field"]').filter({ has: interval });
  await expect(intervalField.locator('[slot="increment"]')).toBeDisabled();
});

async function expectSingleScrollSurface(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element
        .parentElement!.getAnimations({ subtree: true })
        .map((animation) => animation.finished.catch(() => {})),
    );
  });
  const dimensions = await dialog.evaluate((element) => {
    const body = element.querySelector('.dialog-body')!;
    const header = element.querySelector('.dialog-header')!;
    const style = getComputedStyle(element);
    return {
      width: element.clientWidth,
      scroll: element.scrollWidth,
      height: element.clientHeight,
      scrollHeight: element.scrollHeight,
      overflow: style.overflow,
      bodyWidth: body.clientWidth,
      bodyScroll: body.scrollWidth,
      headerVisible: header.getBoundingClientRect().top >= element.getBoundingClientRect().top,
      bodyOverflow: getComputedStyle(body).overflowY,
    };
  });
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
  expect(dimensions.bodyScroll).toBeLessThanOrEqual(dimensions.bodyWidth + 1);
  expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.height + 1);
  expect(dimensions.headerVisible).toBe(true);
  expect(dimensions.bodyOverflow).toBe('auto');
  await expect(dialog.locator('.dialog-header')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '关闭', exact: true })).toBeVisible();
}

test('a long subscription form scrolls inside the dialog while its heading and close control stay reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 780, height: 600 });
  await page.goto('/subscriptions');
  await page
    .getByRole('toolbar', { name: '订阅与开销操作', exact: true })
    .getByRole('button', { name: '添加订阅', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅', exact: true });
  await expectSingleScrollSurface(dialog);
  const header = (await dialog.locator('.dialog-header').boundingBox())!;
  const body = dialog.locator('.dialog-body');
  const footer = dialog.locator('.dialog-footer');
  await expect(footer).toBeVisible();
  // Form actions belong to the fixed dialog shell, outside the one scrollable
  // body. Keep them actionable even when the final form fields are offscreen.
  const footerBefore = (await footer.boundingBox())!;
  await expect(dialog.getByRole('button', { name: '保存订阅', exact: true })).toBeVisible();
  expect(
    await body.evaluate((element) => element.scrollHeight - element.clientHeight),
  ).toBeGreaterThan(10);
  await body.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(dialog.getByRole('button', { name: '保存订阅', exact: true })).toBeVisible();
  expect((await dialog.locator('.dialog-header').boundingBox())!.y).toBeCloseTo(header.y, 1);
  expect((await footer.boundingBox())!.y).toBeCloseTo(footerBefore.y, 1);
  await expectSingleScrollSurface(dialog);
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(dialog).toBeHidden();
});
