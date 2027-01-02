import { expect, test, type Locator, type Page } from '@playwright/test';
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
  await page.route('**/islune-host/fonts/**', (route) =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  );
  await page.route(/\/subscriptions(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/plugin-ui.css"><div id="root"></div><script type="module" src="/plugin-ui.js"></script>',
    }),
  );
  await page.route(/\/plugin-ui\.(js|css)$/, async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    await route.fulfill({
      body: await readFile(join(directory, 'ui', name)),
      contentType: name.endsWith('.js') ? 'text/javascript' : 'text/css',
    });
  });
});

// Playwright's scroll-into-view during native scroll snapping can cancel a sheet entrance.
async function expectBottomSheet(dialog: Locator) {
  await expect(dialog).toBeInViewport({ ratio: 0.999 });
  await expect
    .poll(() =>
      dialog.evaluate((el) => Math.round(innerHeight - el.getBoundingClientRect().bottom)),
    )
    .toBe(0);
}

// Select popovers extend above the sheet. Clicking the visible point avoids a
// synthetic scroll-into-view of the underlying native swipe surface.
async function clickSheetOption(page: Page, name: string) {
  const option = page.getByRole('option', { name, exact: true });
  await expect(option).toBeVisible();
  await option.evaluate(async (el) => {
    const popup = el.closest('[data-slot="select-popover"]')!;
    await Promise.all(popup.getAnimations().map((animation) => animation.finished.catch(() => {})));
  });
  const point = await option.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    return { x, y, reachable: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(point.reachable).toBe(true);
  await page.mouse.click(point.x, point.y);
}

test('subscription inputs keep labels, focus and input styling', async ({ page }) => {
  await page.goto('/subscriptions');
  await page
    .getByRole('toolbar', { name: '订阅管理操作', exact: true })
    .getByRole('button', { name: '添加订阅', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅', exact: true });
  await expectBottomSheet(dialog);
  await dialog.getByRole('button', { name: '自定义', exact: true }).click();
  const name = dialog.getByRole('textbox', { name: '服务名称', exact: true });
  await dialog.getByRole('textbox', { name: '费用', exact: true }).focus();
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
    .getByRole('toolbar', { name: '订阅管理操作' })
    .getByRole('button', { name: '添加订阅' })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅' });
  await expectBottomSheet(dialog);
  await dialog.getByRole('button', { name: '自定义', exact: true }).click();
  const amount = page.getByRole('textbox', { name: '费用', exact: true });
  const amountField = dialog.locator('[data-slot="number-field"]').filter({ has: amount });
  const increment = amountField.locator('[slot="increment"]');
  const decrement = amountField.locator('[slot="decrement"]');
  await expect(decrement).toBeDisabled();
  await increment.click();
  await expect(amount).toHaveValue('0.01');
  await dialog.getByRole('button', { name: '币种' }).click();
  await clickSheetOption(page, 'KWD');
  await increment.click();
  await expect(amount).toHaveValue('0.011');

  await dialog.getByRole('button', { name: /计费周期/ }).click();
  await expect(page.getByRole('option', { name: '自定义' })).toBeVisible();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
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
    const body = element.querySelector('.islune-sheet-body')!;
    const header = element.querySelector('.islune-sheet-header')!;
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
  await expect(dialog.locator('.islune-sheet-header')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '关闭面板', exact: true })).toBeVisible();
}

test('a long subscription form scrolls inside the bottom sheet while its heading and close control stay reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 780, height: 600 });
  await page.goto('/subscriptions');
  await page
    .getByRole('toolbar', { name: '订阅管理操作', exact: true })
    .getByRole('button', { name: '添加订阅', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: '添加订阅', exact: true });
  await expectBottomSheet(dialog);
  expect((await dialog.boundingBox())!.height).toBeCloseTo(576, 0);
  await dialog.getByRole('button', { name: '自定义', exact: true }).click();
  await dialog.getByRole('button', { name: '更多设置' }).click();
  await expect
    .poll(() => dialog.locator('.islune-sheet-body').evaluate((el) => el.scrollTop))
    .toBeGreaterThan(120);
  await expectSingleScrollSurface(dialog);
  const header = (await dialog.locator('.islune-sheet-header').boundingBox())!;
  const body = dialog.locator('.islune-sheet-body');
  const footer = dialog.locator('.islune-sheet-footer');
  await expect(footer).toBeVisible();
  // Form actions belong to the fixed sheet shell, outside the one scrollable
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
  expect((await dialog.locator('.islune-sheet-header').boundingBox())!.y).toBeCloseTo(header.y, 1);
  expect((await footer.boundingBox())!.y).toBeCloseTo(footerBefore.y, 1);
  await expectSingleScrollSurface(dialog);
  await dialog.getByRole('button', { name: '关闭面板', exact: true }).click();
  await expect(dialog).toBeHidden();
});

type ServiceRow = { id: string; name: string; [key: string]: unknown };
const services: ServiceRow[] = [
  {
    id: 'music',
    name: 'Apple Music 家庭',
    category: '音乐',
    price_minor: 1100,
    next_billing_date: '2026-09-04',
  },
  {
    id: 'video',
    name: '腾讯视频 SVIP',
    category: '视频',
    price_minor: 3000,
    next_billing_date: '2026-09-05',
    auto_renew: 0,
  },
  {
    id: 'github',
    name: 'GitHub Pro',
    category: '开发',
    price_minor: 24000,
    next_billing_date: '2026-10-28',
    billing_cycle: 'year',
    notes: '家庭共享',
  },
  {
    id: 'ai',
    name: 'ChatGPT Plus',
    category: 'AI 工具',
    currency: 'USD',
    price_minor: 2000,
    next_billing_date: '2026-09-18',
  },
  {
    id: 'paused',
    name: '暂停测试',
    category: '其他',
    price_minor: 2900,
    status: 'paused',
    next_billing_date: '2026-09-03',
  },
].map((row) => ({
  billing_cycle: 'month',
  start_date: '2026-01-01',
  currency: 'CNY',
  status: 'active',
  auto_renew: 1,
  ...row,
}));

async function seed(
  page: Page,
  rows: ServiceRow[] = services,
  options: Record<string, unknown> = {},
) {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  await page.addInitScript(
    ({ rows, options }) => {
      if (!sessionStorage.getItem('services'))
        sessionStorage.setItem('services', JSON.stringify(rows));
      sessionStorage.setItem('defaults', JSON.stringify(options));
    },
    { rows, options },
  );
}
async function changeFilter(page: Page, label: string) {
  await page.getByRole('button', { name: /筛选订阅/ }).click();
  await page.getByRole('option', { name: label, exact: true }).click();
}
function rateRequests(page: Page) {
  return page.evaluate(() => (window as Window & { rateRequests?: unknown[] }).rateRequests);
}

async function stored(page: Page) {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('services') ?? '[]')) as Promise<
    ServiceRow[]
  >;
}

test.describe('subscription management', () => {
  test.use({ timezoneId: 'Asia/Shanghai' });
  test('the overview converts charges, monthly costs and categories without changing card prices', async ({
    page,
  }) => {
    await seed(page);
    await page.goto('/subscriptions');
    await expect(page.getByRole('heading', { name: '订阅管理' })).toBeVisible();
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥151.00');
    await expect(page.locator('.sub-forecast')).toContainText('月均 ¥201.00');
    await expect(page.locator('.sub-forecast')).toContainText('09/02 参考汇率');
    await expect(page.getByRole('article', { name: 'ChatGPT Plus' })).toContainText('US$20.00');
    await expect(page.getByRole('article')).toHaveCount(5);
    await expect(page.getByRole('article').first()).toContainText('明天');
    await expect(page.getByRole('article', { name: '腾讯视频 SVIP' })).toContainText('还剩 2 天');
    await expect(
      page.getByRole('article', { name: 'Apple Music 家庭' }).locator('[data-app="Apple Music"]'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '查看全部订阅' })).toContainText('4 项有效');
    await page.getByRole('button', { name: /结算币种/ }).click();
    await page.getByRole('option', { name: 'USD' }).click();
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('US$21.57');
    await expect(page.locator('.sub-forecast')).toContainText('月均 US$28.71');
    await expect(page.getByRole('article', { name: 'Apple Music 家庭' })).toContainText('¥11.00');
    await page.getByRole('button', { name: '查看月均费用分类占比' }).click();
    // The currency picker also has a dialog role while its exit animation finishes.
    const distribution = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: '月均费用占比 · USD' }) });
    await expect(distribution).toContainText('AI 工具');
    await expect(distribution).toContainText('US$20.00');
    await expect(distribution).toContainText('US$4.29');
    await page.keyboard.press('Escape');
    await expect(distribution).toBeHidden();
    await page.getByRole('button', { name: /查看 7 天内到期/ }).click();
    await expect(page.getByRole('article')).toHaveCount(2);
    await changeFilter(page, '已暂停');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('article')).toContainText('暂停测试');
    await page.getByRole('button', { name: '查看全部订阅' }).click();
    await page.getByRole('searchbox').fill('家庭共享');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('article')).toContainText('GitHub Pro');
    await page.getByRole('button', { name: '清空搜索' }).click();
    await page.getByRole('button', { name: '订阅排序' }).click();
    await page.getByText('按价格从高到低（同币种）', { exact: true }).click();
    await expect(page.getByRole('article').first()).toContainText('GitHub Pro');
    await page.getByRole('button', { name: '列表视图' }).click();
    await expect(page.getByRole('button', { name: '卡片视图' })).toBeVisible();
    await expect(page.locator('.sub-grid')).toHaveAttribute('data-layout', 'list');
    await expect(page.getByText(/付款|实际支出|支出趋势/)).toHaveCount(0);
    expect(
      await page.evaluate(() => [
        ...new Set((window as Window & { subscriptionTables: string[] }).subscriptionTables),
      ]),
    ).toEqual(['services']);
  });

  test('a third settlement currency is shared by views and the widget follows plugin settings', async ({
    page,
  }) => {
    await seed(page, services, { statsCurrency: 'JPY', defaultCurrency: 'KWD' });
    await page.goto('/subscriptions');
    const forecast = page.locator('.sub-forecast .sub-amount');
    await expect(forecast).toContainText('3,236');
    await expect(page.getByRole('button', { name: /结算币种/ })).toContainText('JPY');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('3,236');
    await expect(page.locator('.sub-events')).toContainText('US$20.00');
    await page.getByRole('tab', { name: '订阅总览' }).click();
    await page.getByRole('button', { name: /结算币种/ }).click();
    await page.getByRole('option', { name: 'KWD' }).click();
    await expect(forecast).toContainText('6.471');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('6.471');
    expect(await rateRequests(page)).toEqual([{}]);
    expect(await stored(page)).toEqual(services);
    const widget = encodeURIComponent(
      JSON.stringify({
        pluginId: 'official.subscriptions',
        widgetId: 'monthly-cost',
        settings: {},
      }),
    );
    await page.goto('/subscriptions?widget=' + widget);
    await expect(page.locator('.sub-widget-fee b')).toContainText('3,236');
    expect(await rateRequests(page)).toEqual([{}]);
  });

  test('exchange rates are only requested for a mix of active currencies, including resume and pause', async ({
    page,
  }) => {
    const rows = services.map((row) => (row.id === 'ai' ? { ...row, status: 'paused' } : row));
    await seed(page, rows, { statsCurrency: 'EUR' });
    await page.goto('/subscriptions');
    const forecast = page.locator('.sub-forecast .sub-amount');
    await expect(forecast).toHaveText('¥11.00');
    await expect(page.getByRole('button', { name: /结算币种/ })).toHaveCount(0);
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('¥11.00');
    await page.getByRole('tab', { name: '订阅总览' }).click();
    expect(await rateRequests(page)).toEqual([]);
    const menu = page.getByRole('button', { name: 'ChatGPT Plus更多操作' });
    await menu.click();
    await page.getByRole('menuitem', { name: '恢复订阅' }).click();
    await expect(forecast).toContainText('19.41');
    expect(await rateRequests(page)).toEqual([{}]);
    await menu.click();
    await page.getByRole('menuitem', { name: '暂停订阅' }).click();
    await expect(forecast).toHaveText('¥11.00');
    await expect(page.locator('.sub-forecast')).not.toContainText('参考汇率');
    expect(await rateRequests(page)).toEqual([{}]);
    await page.reload();
    await expect(forecast).toHaveText('¥11.00');
    expect(await rateRequests(page)).toEqual([]);
  });

  test('offline and incomplete rates explain separate totals and allow retry', async ({ page }) => {
    await seed(page, services, { statsCurrency: 'EUR' });
    await page.addInitScript(() => sessionStorage.setItem('rates', 'offline'));
    await page.goto('/subscriptions');
    const warning = page.getByRole('tabpanel').locator('.sub-rate-notice');
    await expect(warning).toContainText('订阅含多种币种');
    await expect(warning).toContainText('无法获取完整汇率');
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥11.00');
    await page.getByRole('button', { name: /查看原币金额/ }).click();
    await page.getByRole('option', { name: 'USD' }).click();
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('US$20.00');
    await expect(page.locator('.sub-forecast')).toContainText('仅 USD');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('¥11.00 · US$20.00');
    await page.evaluate(() => sessionStorage.setItem('rates', 'missing'));
    await warning.getByRole('button', { name: '重试' }).click();
    await expect.poll(() => rateRequests(page)).toHaveLength(2);
    await expect(warning).toBeVisible();
    await page.evaluate(() => sessionStorage.removeItem('rates'));
    await warning.getByRole('button', { name: '重试' }).click();
    await expect(warning).toHaveCount(0);
    await expect(page.locator('.sub-monthly')).toContainText('US$21.57');
    await page.getByRole('tab', { name: '订阅总览' }).click();
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('US$21.57');
    expect(await rateRequests(page)).toEqual([{}, {}, {}]);
  });

  test('the first overview frames stay put and show no transient empty state', async ({ page }) => {
    await seed(page);
    await page.addInitScript(() => {
      sessionStorage.setItem('rates', 'slow');
      const frames: number[][] = [];
      Object.assign(window, { overviewFrames: frames });
      const capture = () => {
        const view = document.querySelector('.sub-main');
        if (view)
          frames.push([
            view.getBoundingClientRect().top,
            view.querySelector('.sub-amount')!.getBoundingClientRect().top,
            view.querySelector('.sub-grid')?.getBoundingClientRect().top ?? -1,
          ]);
        if (frames.length < 25) requestAnimationFrame(capture);
      };
      requestAnimationFrame(capture);
    });
    const frames = () =>
      page.evaluate(() => (window as Window & { overviewFrames: number[][] }).overviewFrames);
    for (const width of [1440, 920, 780]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/subscriptions');
      await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥151.00');
      await expect.poll(async () => (await frames()).length).toBe(25);
      const positions = await frames();
      expect(positions[0][2]).toBeGreaterThan(0);
      for (let column = 0; column < 3; column++) {
        const ys = positions.map((row) => row[column]);
        expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
      }
    }
  });

  test('the right-side menu stays reachable and the edit focus rings fit the disclosure', async ({
    page,
  }) => {
    await seed(page);
    await page.setViewportSize({ width: 1120, height: 760 });
    await page.goto('/subscriptions');
    const more = page.getByRole('button', { name: 'Apple Music 家庭更多操作' });
    const anchor = (await more.boundingBox())!;
    await more.click();
    const menu = page.getByRole('menu', { name: '管理订阅' });
    await expect(menu).toBeInViewport({ ratio: 0.999 });
    await expect
      .poll(async () => (await menu.boundingBox())!.x)
      .toBeGreaterThan(anchor.x + anchor.width);
    await menu.getByRole('menuitem', { name: '编辑订阅' }).click();
    const sheet = page.getByRole('dialog', { name: '编辑订阅' });
    await expectBottomSheet(sheet);
    await expect(sheet.getByRole('switch', { name: '自动续费' })).toBeChecked();
    await sheet.getByRole('button', { name: '更多设置' }).click();
    const notes = sheet.getByRole('textbox', { name: '备注' });
    await expect(notes).toBeInViewport({ ratio: 0.999 });
    await notes.focus();
    await expect(notes).toBeFocused();
    const clearance = await sheet.locator('[data-slot="disclosure-content"]').evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const fields = panel.querySelectorAll(
        'textarea, [data-slot="input"], .numeric-field-group, [data-slot="date-input-group"], [data-slot="select-trigger"]',
      );
      return Array.from(fields).map((field) => {
        const rect = field.getBoundingClientRect();
        return Math.min(
          rect.left - bounds.left,
          bounds.right - rect.right,
          bounds.bottom - rect.bottom,
        );
      });
    });
    expect(clearance.length).toBeGreaterThanOrEqual(6);
    expect(Math.min(...clearance)).toBeGreaterThanOrEqual(3);
    await sheet.getByRole('button', { name: '取消', exact: true }).click();
    await expect(sheet).toBeHidden();
    await page.setViewportSize({ width: 390, height: 680 });
    await more.click();
    await expect(menu).toBeInViewport({ ratio: 0.999 });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });

  test('quick renewal is limited to expiring manual services and clears trial dates', async ({
    page,
  }) => {
    await seed(page, [
      ...services,
      {
        ...services[1],
        id: 'trial',
        name: '试用订阅',
        status: 'trial',
        trial_end_date: '2026-09-03',
        next_billing_date: '2026-09-03',
      },
      { ...services[1], id: 'far', name: '下周订阅', next_billing_date: '2026-09-11' },
      { ...services[1], id: 'expired', name: '上月订阅', next_billing_date: '2026-08-28' },
      { ...services[1], id: 'paused2', name: '暂停订阅', status: 'paused' },
    ]);
    await page.goto('/subscriptions');
    await expect(page.locator('.sub-renew')).toHaveCount(3);
    const action = page.getByRole('button', { name: '为腾讯视频 SVIP续费' });
    await action.click();
    const dialog = page.getByRole('dialog', { name: '续费一个周期？' });
    await expect(dialog).toContainText('10月5日');
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(action).toBeVisible();
    await page.getByRole('button', { name: '列表视图' }).click();
    await action.click();
    await dialog.getByRole('button', { name: '确认续费' }).click();
    await expect(action).toBeHidden();
    await expect(page.getByRole('article', { name: '腾讯视频 SVIP' })).toContainText('10月5日');
    await page.getByRole('button', { name: '为试用订阅续费' }).click();
    await dialog.getByRole('button', { name: '确认续费' }).click();
    await expect(page.getByRole('article', { name: '试用订阅' })).toContainText('10月3日');
    expect((await stored(page)).find((row) => row.id === 'trial')).toMatchObject({
      status: 'active',
      trial_end_date: null,
      auto_renew: 0,
    });
    await page.getByRole('button', { name: '为上月订阅续费' }).click();
    await expect(dialog).toContainText('10月3日');
  });

  test('a preset fills the form and exact minor units, editing, pause, resume and soft deletion work', async ({
    page,
  }) => {
    await seed(page, []);
    await page.goto('/subscriptions');
    await expect(page.getByText('当前无任何订阅', { exact: true })).toBeVisible();
    expect(await rateRequests(page)).toEqual([]);
    await expect(
      page.locator('.sub-main :is(.sub-icon, .sub-choice, .sub-toolbar, svg)'),
    ).toHaveCount(0);
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥0.00');
    await page.getByRole('button', { name: '添加订阅' }).click();
    const modal = page.getByRole('dialog');
    await expectBottomSheet(modal);
    await modal.getByRole('button', { name: 'Apple Music', exact: true }).click();
    await expect(modal.getByRole('switch', { name: '自动续费' })).not.toBeChecked();
    const amount = modal.getByRole('textbox', { name: '费用', exact: true });
    await expect(modal.getByRole('textbox', { name: '服务名称' })).toHaveValue('Apple Music');
    await expect(modal.getByRole('textbox', { name: '分类' })).toBeHidden();
    await modal.getByRole('button', { name: '更换应用' }).click();
    await modal.getByRole('searchbox').fill('奈飞');
    await modal.getByRole('button', { name: 'Netflix', exact: true }).click();
    await expect(amount).toBeFocused();
    await amount.fill('12.34');
    await amount.press('Tab');
    await modal.getByRole('button', { name: '保存订阅' }).click();
    const card = page.getByRole('article', { name: 'Netflix' });
    await expect(card).toContainText('¥12.34');
    expect((await stored(page))[0]).toMatchObject({
      category: '视频娱乐',
      price_minor: 1234,
      auto_renew: 0,
    });
    await expect(page.locator('.sub-sheet')).toHaveCount(0);
    // Click the price, outside the title and the actions menu.
    const box = (await card.getByText('¥12.34').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expectBottomSheet(page.getByRole('dialog', { name: '编辑订阅' }));
    await amount.fill('19.99');
    await modal.getByRole('button', { name: '保存订阅' }).click();
    await expect(card).toContainText('¥19.99');
    await page.reload();
    await expect(card).toContainText('¥19.99');
    const more = page.getByRole('button', { name: 'Netflix更多操作' });
    await more.click();
    await page.getByRole('menuitem', { name: '暂停订阅' }).click();
    await expect(card).toContainText('已暂停');
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥0.00');
    await more.click();
    await page.getByRole('menuitem', { name: '恢复订阅' }).click();
    await expect(card).toContainText('今天');
    await more.click();
    await page.getByRole('menuitem', { name: '删除订阅' }).click();
    await modal.getByRole('button', { name: '取消' }).click();
    await expect(card).toBeVisible();
    await more.click();
    await page.getByRole('menuitem', { name: '删除订阅' }).click();
    await modal.getByRole('button', { name: '移入回收站' }).click();
    await expect(page.getByText('当前无任何订阅')).toBeVisible();
    expect(await stored(page)).toHaveLength(0);
    expect(await rateRequests(page)).toEqual([]);
  });

  test('bottom sheet keeps the preset picker and only common fields in separate steps', async ({
    page,
  }) => {
    await seed(page);
    await page.setViewportSize({ width: 1000, height: 720 });
    await page.goto('/subscriptions');
    await page.getByRole('button', { name: '添加订阅' }).click();
    const sheet = page.getByRole('dialog', { name: '添加订阅' });
    await expectBottomSheet(sheet);
    await expect(sheet.getByRole('textbox', { name: '服务名称' })).toHaveCount(0);
    await expect(sheet.getByRole('searchbox')).toHaveAttribute('placeholder', /搜索 \d{3} 个应用/);
    expect((await sheet.boundingBox())!.height).toBeCloseTo(672, 0);
    const tiles = sheet.locator('.sub-choice');
    const initialCount = await tiles.count();
    expect(initialCount).toBeGreaterThan(5);
    expect(initialCount).toBeLessThan(100);
    await sheet.locator('.islune-sheet-body').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => tiles.count()).toBeGreaterThan(initialCount);
    await sheet.locator('.islune-sheet-body').evaluate((el) => {
      el.scrollTop = 0;
    });
    await sheet.getByRole('button', { name: /应用分类/ }).click();
    await clickSheetOption(page, '云存储');
    await expect(sheet.getByRole('button', { name: 'Netflix' })).toHaveCount(0);
    await sheet.getByRole('searchbox').fill('Quark');
    await expect(sheet.locator('.sub-choice')).toHaveCount(1);
    await sheet.getByRole('button', { name: '夸克网盘' }).click();
    await expect(sheet.getByRole('searchbox')).toHaveCount(0);
    await expect(sheet.getByRole('textbox', { name: '服务名称' })).toHaveValue('夸克网盘');
    await expect(sheet.getByRole('textbox', { name: '分类' })).toBeHidden();
    await expect(sheet.getByRole('textbox', { name: '提前提醒' })).toBeHidden();
    await expect(sheet.getByRole('textbox', { name: '每隔几个周期' })).toBeHidden();
    expect(
      await sheet.locator('.islune-sheet-body').evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(1);
    const price = sheet.getByRole('textbox', { name: '费用', exact: true });
    await expect(price).toBeFocused();
    await price.fill('68.50');
    await sheet.getByRole('button', { name: /计费周期/ }).click();
    await clickSheetOption(page, '每季');
    await expect(sheet.getByRole('switch', { name: '自动续费' })).not.toBeChecked();
    await sheet.getByRole('button', { name: /选择到期日期/ }).click();
    await page.getByRole('button', { name: /2026年9月20日/ }).click();
    await sheet.getByRole('button', { name: '保存订阅' }).click();
    const card = page.getByRole('article', { name: '夸克网盘' });
    await expect(card).toContainText('9月20日');
    await expect(card).toContainText('手动续费');
    await expect(card).toContainText('/ 季');
    expect((await stored(page)).find((row) => row.name === '夸克网盘')).toMatchObject({
      price_minor: 6850,
      auto_renew: 0,
      billing_cycle: 'month',
      billing_interval: 3,
      category: '云存储',
      next_billing_date: '2026-09-20',
      reminder_days: 3,
    });
  });

  test('a custom service inherits defaults, keeps advanced fields and can switch back without losing input', async ({
    page,
  }) => {
    await seed(page, [], {
      defaultCurrency: 'JPY',
      defaultInterval: 3,
      defaultReminderDays: 1,
      defaultAutoRenew: true,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/subscriptions');
    await page.getByRole('button', { name: '添加订阅', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: '添加订阅' });
    await expectBottomSheet(sheet);
    expect((await sheet.boundingBox())!.height).toBeCloseTo(732, 0);
    await page.setViewportSize({ width: 375, height: 670 });
    await expectBottomSheet(sheet);
    expect((await sheet.boundingBox())!.height).toBeCloseTo(654, 0);
    await sheet.getByRole('searchbox').fill('我的自定义服务');
    await sheet.getByRole('button', { name: '用这个名称自定义订阅' }).click();
    await expect(sheet.getByRole('textbox', { name: '服务名称' })).toHaveValue('我的自定义服务');
    const price = sheet.getByRole('textbox', { name: '费用', exact: true });
    await price.fill('1234');
    await price.press('Tab');
    await sheet.getByRole('button', { name: '更换应用' }).click();
    await sheet.getByRole('button', { name: '返回表单' }).click();
    await expect(price).toHaveValue('1234');
    const details = sheet.getByRole('button', { name: '更多设置' });
    await expect(sheet.locator('textarea')).toHaveCount(0);
    await details.click();
    const category = sheet.getByRole('textbox', { name: '分类' });
    await expect(category).toBeInViewport({ ratio: 0.999 });
    await expectSingleScrollSurface(sheet);
    await category.fill('自定义分类');
    const notes = sheet.getByRole('textbox', { name: '备注' });
    // Scroll only the body, as a user would. Scrolling the enclosing swipe
    // surface during disclosure expansion dismisses the bottom sheet.
    await sheet.locator('.islune-sheet-body').evaluate((el) => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
    });
    await expect(notes).toBeInViewport({ ratio: 0.999 });
    await notes.fill('订阅套餐');
    await expectSingleScrollSurface(sheet);
    await details.click();
    await expect(notes).toBeHidden();
    await details.click();
    await expect(notes).toHaveValue('订阅套餐');
    await sheet.getByRole('button', { name: '保存订阅' }).click();
    await expect(page.getByRole('article', { name: '我的自定义服务' })).toBeVisible();
    expect((await stored(page))[0]).toMatchObject({
      name: '我的自定义服务',
      category: '自定义分类',
      price_minor: 1234,
      currency: 'JPY',
      auto_renew: 1,
      billing_interval: 3,
      reminder_days: 1,
      start_date: '',
      notes: '订阅套餐',
    });
  });

  test('a price edit in a short month keeps the original billing day', async ({ page }) => {
    await seed(page, [{ ...services[0], next_billing_date: '2026-08-31' }]);
    await page.goto('/subscriptions');
    const card = page.getByRole('article', { name: 'Apple Music 家庭' });
    await expect(card).toContainText('9月30日');
    await card.getByRole('button', { name: '编辑Apple Music 家庭' }).click();
    const sheet = page.getByRole('dialog', { name: '编辑订阅' });
    await expectBottomSheet(sheet);
    const price = sheet.getByRole('textbox', { name: '费用', exact: true });
    await price.fill('24.58');
    await price.press('Enter');
    await expect(sheet).toBeHidden();
    await expect(card).toContainText('¥24.58');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await page.getByRole('button', { name: '下个月' }).click();
    await expect(page.locator('.sub-events')).toContainText('10月31日');
  });

  test('view switch slides both panels together with a fixed header and clear edges', async ({
    page,
  }) => {
    await seed(page);
    await page.goto('/subscriptions');
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥151.00');
    const viewport = page.locator('.sub-viewport');
    const rail = page.locator('.sub-views');
    const overview = page.getByRole('tab', { name: '订阅总览' });
    const calendar = page.getByRole('tab', { name: '续费日历' });
    const header = page.locator('.page-header');
    const origin = await header.boundingBox();
    const start = await page.locator('.sub-overview').boundingBox();
    await expect(overview.locator('[data-slot="tabs-indicator"]')).toHaveCSS(
      'pointer-events',
      'none',
    );
    await expect(rail).toHaveCSS('transform', 'none');
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await expect(page.getByRole('tabpanel')).toHaveAttribute(
      'id',
      (await overview.getAttribute('aria-controls'))!,
    );

    // Sample the actual CSS transition at a known time, independent of machine speed.
    await rail.evaluate((element) => {
      function sample(event: Event) {
        if (event.target !== element) return;
        const transition = element
          .getAnimations()
          .find((a) => a instanceof CSSTransition && a.transitionProperty === 'transform');
        if (!transition) return;
        const duration = Number(transition.effect!.getTiming().duration);
        transition.currentTime = duration / 5;
        const bounds = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        Object.assign(window, {
          slideSample: {
            panel: bounds('.sub-overview').x,
            list: bounds('.sub-grid').x,
            incoming: bounds('.sub-schedule').x,
            width: bounds('.sub-views').width,
            header: [bounds('.page-header').x, bounds('.page-header').y],
            filters: [
              getComputedStyle(element).filter,
              getComputedStyle(element.parentElement!, '::before').backdropFilter,
              getComputedStyle(element.parentElement!, '::after').backdropFilter,
            ],
          },
        });
        element.removeEventListener('transitionrun', sample);
      }
      element.addEventListener('transitionrun', sample);
    });

    await calendar.click();
    await expect(page.getByRole('tabpanel', { name: '续费日历' })).toHaveCount(1);
    await expect(page.getByRole('tabpanel')).toHaveAttribute(
      'id',
      (await calendar.getAttribute('aria-controls'))!,
    );
    await expect(viewport).not.toHaveAttribute('data-moving');
    const sample = await page.evaluate(
      () =>
        (
          window as Window & {
            slideSample: {
              panel: number;
              list: number;
              incoming: number;
              width: number;
              header: number[];
              filters: string[];
            };
          }
        ).slideSample,
    );
    expect(sample.header).toEqual([origin!.x, origin!.y]);
    expect(sample.panel).toBeLessThan(start!.x);
    expect(sample.panel).toBeGreaterThan(start!.x - sample.width);
    expect(sample.list).toBeCloseTo(sample.panel, 1);
    expect(sample.incoming - sample.panel).toBeCloseTo(sample.width, 1);
    expect(sample.filters).toEqual(['none', 'none', 'none']);
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await page.locator('[data-day="2026-09-05"]').click();
    await expect(page.locator('.sub-events')).toContainText('腾讯视频');
    // Use actual coordinates so Playwright cannot wait out the moving indicator.
    const target = await calendar.boundingBox();
    await overview.click();
    await page.mouse.click(target!.x + target!.width / 2, target!.y + target!.height / 2);
    await expect(calendar).toHaveAttribute('aria-selected', 'true');
    await expect(viewport).not.toHaveAttribute('data-moving');
    await expect(page.locator('.sub-events')).toContainText('腾讯视频');
    await expect(page.locator('.sub-event')).toHaveCount(1);
    await overview.click();
    await expect(viewport).not.toHaveAttribute('data-moving');
    await expect(rail).toHaveCSS('transform', 'none');
    expect(await header.boundingBox()).toEqual(origin);
    expect(await page.locator('.sub-overview').boundingBox()).toEqual(start);
    expect(
      await page.locator('.content').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  });

  test('keyboard selection never enters the outgoing panel and either reduced-motion setting skips sliding', async ({
    page,
  }) => {
    await seed(page);
    await page.goto('/subscriptions');
    const calendar = page.getByRole('tab', { name: '续费日历' });
    const overview = page.getByRole('tab', { name: '订阅总览' });
    const viewport = page.locator('.sub-viewport');
    await overview.press('ArrowRight');
    await expect(calendar).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Tab');
    await expect(viewport).not.toHaveAttribute('data-moving');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.sub-main'))).toBe(false);
    await calendar.press('ArrowLeft');
    await expect(overview).toHaveAttribute('aria-selected', 'true');
    await expect(viewport).not.toHaveAttribute('data-moving');
    for (const mode of ['app', 'os']) {
      await page
        .locator('html')
        .evaluate((el, app) => el.classList.toggle('reduce-motion', app), mode === 'app');
      if (mode === 'os') await page.emulateMedia({ reducedMotion: 'reduce' });
      await calendar.click();
      await expect(page.getByRole('tabpanel', { name: '续费日历' })).toHaveCount(1);
      await expect(page.locator('.sub-views')).toHaveCSS('transition-property', 'none');
      expect(await page.locator('.sub-views').evaluate((el) => el.getAnimations().length)).toBe(0);
      expect(await viewport.evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none');
      await overview.click();
      await expect(viewport).not.toHaveAttribute('data-moving');
      await expect(page.locator('.sub-views')).toHaveCSS('transform', 'none');
    }
  });

  test('calendar navigation and manual renewal update the same card', async ({ page }) => {
    await seed(page);
    await page.goto('/subscriptions');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('¥151.00');
    await expect(page.locator('.sub-monthly')).toContainText('CNY · 2026-09-02 参考汇率');
    await page.locator('[data-day="2026-09-05"]').click();
    await expect(page.locator('.sub-event')).toHaveCount(1);
    await expect(page.locator('.sub-event')).toContainText('腾讯视频');
    await page.getByRole('button', { name: '下个月' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('10 月预计扣费');
    await expect(page.locator('.sub-events')).toContainText('GitHub Pro');
    await page.getByRole('button', { name: '回到本月' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('9 月预计扣费');
    await page.getByRole('tab', { name: '订阅总览' }).click();
    await page.getByRole('button', { name: '腾讯视频 SVIP更多操作' }).click();
    await page.getByRole('menuitem', { name: '续订一个周期' }).click();
    await expect(page.getByRole('dialog', { name: '续费一个周期？' })).toContainText('10月5日');
    await page.getByRole('button', { name: '确认续费' }).click();
    await expect(page.getByRole('article', { name: '腾讯视频 SVIP' })).toContainText('10月5日');
    expect((await stored(page)).find((row) => row.id === 'video')?.next_billing_date).toBe(
      '2026-10-05',
    );
  });

  test('permission loss never looks like an empty library and a rejected save retains the draft', async ({
    page,
  }) => {
    await seed(page, []);
    await page.addInitScript(() => sessionStorage.setItem('deny', 'select'));
    await page.goto('/subscriptions');
    await expect(page.getByText('订阅权限已撤销')).toBeVisible();
    await expect(page.getByRole('button', { name: '添加订阅' })).toBeDisabled();
    await page.evaluate(() => sessionStorage.setItem('deny', 'insert'));
    await page.getByRole('button', { name: '重试' }).click();
    await page.getByRole('button', { name: '添加订阅' }).click();
    await expectBottomSheet(page.getByRole('dialog'));
    await page.getByRole('button', { name: '自定义', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const name = dialog.getByRole('textbox', { name: '服务名称' });
    await expectBottomSheet(dialog);
    await name.fill('草稿');
    await dialog.getByRole('button', { name: '保存订阅' }).click();
    await expect(dialog.getByRole('alert')).toContainText('订阅权限已撤销');
    await expect(name).toHaveValue('草稿');
    await page.evaluate(() => sessionStorage.removeItem('deny'));
    await dialog.getByRole('button', { name: '保存订阅' }).click();
    await expect(page.getByRole('article', { name: '草稿' })).toBeVisible();
  });

  test('narrow layouts, rapid switching and both reduced motion settings work for long names', async ({
    page,
  }) => {
    await seed(page, [
      ...services,
      {
        ...services[0],
        id: 'long',
        category: '测试分类'.repeat(15),
        name: '长名称'.repeat(60),
        price_minor: 90000123456789,
      },
    ]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/subscriptions');
    for (const width of [1150, 880, 760, 550, 390, 330]) {
      await page.setViewportSize({ width, height: 680 });
      await expect(page.getByRole('article')).toHaveCount(6);
      expect(
        await page.locator('.content').evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByRole('button', { name: '列表视图' }).click();
      expect(
        await page.locator('.content').evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByRole('button', { name: '卡片视图' }).click();
    }
    await page.evaluate(() => document.documentElement.classList.add('reduce-motion'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: /查看 7 天内到期/ }).click();
    await expect(page.getByRole('article')).toHaveCount(3);
    await expect(page.locator('.sub-track [data-slot="progress-bar-fill"]').first()).toHaveCSS(
      'animation-name',
      'none',
    );
    await page.getByRole('tab', { name: '续费日历' }).click();
    expect(
      await page.locator('.content').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  });

  test('large libraries render in batches while totals and searches include every record', async ({
    page,
  }) => {
    const rows = Array.from({ length: 1003 }, (_, i) => ({
      ...services[0],
      id: 'plan-' + i,
      name: '订阅' + String(i).padStart(4, '0'),
      price_minor: 25,
    }));
    await seed(page, rows);
    await page.goto('/subscriptions');
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥250.75');
    await expect(page.getByRole('button', { name: '查看全部订阅' })).toContainText('1003 项有效');
    const cards = page.getByRole('article');
    const rendered = await cards.count();
    expect(rendered).toBeGreaterThan(1);
    expect(rendered).toBeLessThan(1003);
    const first = cards.first();
    await first.hover();
    await expect
      .poll(() =>
        first
          .locator('[data-slot="card"]')
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42),
      )
      .toBeLessThan(-1);
    await page.locator('.content').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => cards.count()).toBeGreaterThan(rendered);
    await page.getByRole('searchbox').fill('订阅1002');
    await expect(cards).toHaveCount(1);
    await expect(cards).toHaveAccessibleName('订阅1002');
    await expect(page.locator('.sub-forecast .sub-amount')).toHaveText('¥250.75');
    await page.getByRole('tab', { name: '续费日历' }).click();
    await expect(page.locator('.sub-monthly')).toContainText('¥250.75');
    await expect(page.locator('.sub-event').first()).toBeVisible();
    expect(await page.locator('.sub-event').count()).toBeLessThan(rows.length);
    await page.getByRole('tab', { name: '订阅总览' }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('订阅1002');
  });

  test('each dashboard size shows only subscriptions and respects the configured range and currency', async ({
    page,
  }) => {
    await seed(page);
    for (const [id, width, height, shown] of [
      ['monthly-cost', 300, 145, '≈¥151.00'],
      ['subscription-count', 156, 86, '4 项有效'],
      ['category-expenses', 314, 148, '视频'],
      ['expiring-services', 272, 120, '腾讯视频'],
      ['upcoming-bills', 260, 110, 'Apple Music'],
    ] as const) {
      const widget = encodeURIComponent(
        JSON.stringify({
          pluginId: 'official.subscriptions',
          widgetId: id,
          settings: { days: 7, limit: 2, currency: 'CNY' },
        }),
      );
      await page.setViewportSize({ width, height });
      await page.goto('/subscriptions?widget=' + widget);
      const body = page.locator('.widget-body');
      await expect(body).toContainText(shown);
      expect(await rateRequests(page)).toEqual(
        ['monthly-cost', 'category-expenses'].includes(id) ? [{}] : [],
      );
      await expect(page.locator('html')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await page.locator('html').evaluate((el) => el.setAttribute('data-theme', 'dark'));
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(body).not.toContainText('US$');
      await expect(body).not.toContainText('已暂停');
      if (id === 'upcoming-bills') {
        await expect(body).not.toContainText('腾讯视频');
        await expect(body.locator('a')).toHaveAttribute('href', '/subscriptions?id=music');
      }
      expect(
        await body.evaluate((el) =>
          Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight),
        ),
      ).toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(() => [
          ...new Set((window as Window & { subscriptionTables: string[] }).subscriptionTables),
        ]),
      ).toEqual(['services']);
    }
    await page.setViewportSize({ width: 900, height: 760 });
    await page.goto('/subscriptions?route=' + encodeURIComponent('/subscriptions?id=music'));
    const edit = page.getByRole('dialog', { name: '编辑订阅' });
    const name = edit.getByRole('textbox', { name: '服务名称' });
    await expect(name).toHaveValue('Apple Music 家庭');
    await expectBottomSheet(edit);
    await edit.getByRole('button', { name: '关闭面板' }).click();
    await expect(edit).toBeHidden();
    // The desktop app reuses the page when the same dashboard row is clicked again.
    await page.evaluate(() =>
      window.postMessage({ type: 'islune-plugin-navigate', route: '/subscriptions?id=music' }, '*'),
    );
    await expect(name).toHaveValue('Apple Music 家庭');
  });
});
