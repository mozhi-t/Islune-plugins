import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginUI } from '../fixtures/build-fixture.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
test.use({
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce',
  viewport: { width: 320, height: 636 },
});
test.setTimeout(90_000);
test.beforeEach(({ page }) => {
  page.setDefaultTimeout(8000);
});

async function open(page: Page, plugin: string, query = '') {
  const directory = await mkdtemp(join(root, '.test-runtime/mobile-'));
  const source = join(root, 'plugins/official', plugin);
  const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
  expect(manifest.entrypoints.mobileUi).toBe('ui/mobile.html');
  const args = new URLSearchParams(query);
  const widget = args.has('widget');
  const settings = args.has('settings');
  const entries = [
    ...(widget || settings
      ? []
      : [
          join(
            root,
            'tests/e2e/fixtures',
            (plugin === 'notes' ? 'notes-editor' : plugin) + '-data.ts',
          ),
        ]),
    join(source, 'src/ui.mobile.tsx'),
  ];
  await mkdir(join(directory, 'src'));
  await writeFile(
    join(directory, 'src/ui.mobile.tsx'),
    entries.map((file) => 'import ' + JSON.stringify(file.replaceAll('\\', '/')) + ';').join('\n'),
  );
  await buildPluginUI(directory, manifest.id, manifest);
  const html = await readFile(join(source, manifest.entrypoints.mobileUi), 'utf8');
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/mobile.html')
      return route.fulfill({
        contentType: 'text/html',
        body: html.replace('<html ', '<html data-islune-device="mobile" '),
      });
    if (path === '/plugin-ui.mobile.js' || path === '/plugin-ui.mobile.css')
      return route.fulfill({
        body: await readFile(join(directory, 'ui', path.slice(1))),
        contentType: path.endsWith('js') ? 'text/javascript' : 'text/css',
      });
    return route.abort();
  });
  if (!widget && !settings && plugin === 'notes') args.set('route', '/notes?id=sample');
  await page.goto('/mobile.html?' + args);
  await expect(
    page.locator(widget ? '.widget-body' : settings ? '.phone-settings' : '.phone-page'),
  ).toBeVisible();
}

async function back(page: Page) {
  return page.evaluate(
    () =>
      !document.dispatchEvent(new CustomEvent('islune-back', { bubbles: true, cancelable: true })),
  );
}
async function fitted(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [
          ...document.querySelectorAll<HTMLElement>('.official-page-content,.islune-sheet-body'),
        ].every((e) => e.scrollWidth <= e.clientWidth + 1),
    ),
  ).toBe(true);
}

async function openWidget(page: Page, plugin: string, widgetId: string) {
  await page.addInitScript((plugin) => {
    const rows =
      plugin === 'subscriptions'
        ? Array.from({ length: 1234 }, (_, index) => ({
            id: String(index),
            name: '示例订阅 ' + index,
            price_minor: 1501,
            currency: 'CNY',
            status: 'active',
            billing_cycle: 'month',
            next_billing_date: '2099-01-01',
          }))
        : ['第一条', '第二条'].map((title, index) => ({
            id: String(index),
            content: title + '这是一段需要换行的文字。\n' + 'hello'.repeat(60),
            created_at: '2026-12-06T12:00:00Z',
          }));
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        invoke: async (
          command: string,
          args: {
            operation: string;
            payload: { offset?: number; limit?: number };
          },
        ) => {
          if (command !== 'database_request') return {};
          if (args.operation === 'count') return { count: rows.length };
          const { offset = 0, limit = rows.length } = args.payload;
          return rows.slice(offset, offset + limit);
        },
      },
    });
  }, plugin);
  const widget = { pluginId: 'official.' + plugin, widgetId, settings: {} };
  await open(page, plugin, '?widget=' + encodeURIComponent(JSON.stringify(widget)));
}

test('订阅数量卡片保留完整数字，只显示能放下的图标', async ({ page }) => {
  await openWidget(page, 'subscriptions', 'subscription-count');
  const count = page.getByRole('link', { name: /^共 1234 项订阅/ });
  await expect(count.locator('b')).toHaveText('1234');
  for (const width of [86, 101, 115, 148, 170, 328]) {
    await page.setViewportSize({ width, height: 87 });
    await expect(count.locator('b')).toBeInViewport({ ratio: 0.99 });
    const layout = await count.evaluate((el) => {
      const logos = el.querySelector('.sub-widget-logos')!.getBoundingClientRect();
      const icons = [...el.querySelectorAll('.sub-icon')]
        .map((icon) => icon.getBoundingClientRect())
        .filter((box) => box.width > 0);
      return {
        available: logos.width,
        visible: icons.length,
        fits:
          el.scrollWidth <= el.clientWidth &&
          icons.every((box) => box.right <= logos.right && box.right <= innerWidth),
      };
    });
    expect(layout.fits).toBe(true);
    expect(layout.visible).toBe([24, 44, 64].filter((size) => size <= layout.available).length);
    if (width === 86) expect(layout.visible).toBe(0);
    if (width === 328) expect(layout.visible).toBe(3);
  }
});

test('灵感回顾在最小卡片中也能切换长文，并可点按正文', async ({ page }) => {
  await openWidget(page, 'fragments', 'random-fragment');
  const next = page.getByRole('button', { name: '换一个' });
  const entry = page.locator('.widget-body a');
  for (const [width, height] of [
    [113, 87],
    [148, 117],
    [328, 207],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(next).toBeInViewport({ ratio: 0.99 });
    await expect(entry).toBeInViewport({ ratio: 0.99 });
    const previous = await entry.getAttribute('href');
    await next.tap();
    await expect(entry).not.toHaveAttribute('href', previous!);
    expect(
      await page
        .locator('.widget-body')
        .evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
    ).toBe(true);
  }
  await expect(entry).toContainText('2026-12-06');
  await entry.tap();
});

test('深色主页保持插件卡片背景透明，内容沿用深色主题', async ({ page }) => {
  await openWidget(page, 'notes', 'recent-notes');
  await page.locator('html').evaluate((el) => {
    el.dataset.theme = 'dark';
  });
  const html = page.locator('html');
  const body = page.locator('body');
  await expect(html).toHaveCSS('color-scheme', /only light|light only/);
  await expect(body).toHaveCSS('color-scheme', 'dark');
  await expect(html).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(body).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await html.evaluate((element) => element.removeAttribute('data-widget-frame'));
  await expect(html).toHaveCSS('color-scheme', 'dark');
});

test('笔记在手机横屏仍使用抽屉，返回列表前保存标题', async ({ page }) => {
  await open(page, 'notes');
  const title = page.getByLabel('笔记标题');
  await expect(title).toBeVisible();
  await fitted(page);
  await title.fill('手机笔记');
  await page.setViewportSize({ width: 854, height: 390 });
  await page.getByRole('button', { name: '展开笔记侧栏' }).tap();
  await expect(page.locator('.phone-notes .phone-drawer')).toHaveAttribute('data-open', 'true');
  expect(await back(page)).toBe(true);
  await expect(title).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(page.locator('.notes-library-row').first()).toContainText('手机笔记');
  expect(await back(page)).toBe(false);
});

test('手机笔记图片尺寸面板内能调节宽度且不会溢出屏幕', async ({ page }) => {
  await open(page, 'notes');
  const editor = page.locator('.notes-editor .tiptap');
  await editor.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 120;
    const fixture = window as any;
    fixture.isTauri = true;
    fixture.__TAURI_INTERNALS__ = {
      invoke: async (command: string) => {
        if (command === 'attachment_read') return { dataUrl: canvas.toDataURL() };
        throw Error(command);
      },
    };
    (element as any).editor.commands.setContent({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '示例插图' }] },
        {
          type: 'image',
          attrs: { attachmentId: 'touch', src: 'islune://attachment/touch' },
        },
        { type: 'paragraph' },
      ],
    });
  });
  const image = editor.locator('figure[data-attachment-id="touch"] img');
  await image.tap();
  const menu = page.getByRole('dialog', { name: '图片尺寸' });
  await expect(menu).toBeInViewport({ ratio: 1 });
  const field = menu.getByRole('textbox', { name: '宽度', exact: true });
  const width = Number(await field.inputValue());
  expect(width).toBeGreaterThan(64);
  await menu.getByRole('button', { name: '减少宽度' }).tap();
  await expect(field).toHaveValue(String(width - 1));
  await expect(menu.getByRole('button', { name: '恢复原始尺寸' })).toBeInViewport({ ratio: 1 });
  expect(await menu.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await fitted(page);
  // The Android host targets the dialog itself if the stepper did not take focus.
  await menu.evaluate((element) => {
    const focused = document.activeElement;
    (focused && element.contains(focused) ? focused : element).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(menu).toBeHidden();
  await expect(page.locator('.notes-main')).toBeFocused();
  await expect(image).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(editor).toBeHidden();
});

test('手机导入 Markdown 后立即保存正文，返回列表重开仍有格式和中文', async ({ page }) => {
  await open(page, 'notes', '?slowDraft');
  await page.getByRole('button', { name: '展开笔记侧栏' }).tap();
  await page.evaluate(() => {
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        invoke: async (command: string) => {
          if (command === 'dialog_open') return 'test-import.md';
          if (command === 'markdown_import')
            return {
              resourceId: crypto.randomUUID(),
              name: '导入测试 (1).md',
              content: '# 导入测试\n\n# 笔记标题\n\n导回的**正文**\n\n含有中文。',
              importedImages: 0,
              warnings: [],
            };
        },
      },
    });
  });
  await page.getByRole('button', { name: '导入 Markdown' }).tap();
  await expect(page.getByLabel('笔记标题')).toHaveValue('导入测试');
  const inserted = await page.evaluate(() => (window as any).noteFixture.documents.at(-1));
  expect(inserted.version).toBe(1);
  expect(inserted.plain_text).toContain('含有中文。');
  expect(inserted.plain_text).not.toContain('导入测试');
  expect(inserted.import_markdown).toBeFalsy();
  const editor = page.locator('.tiptap').first();
  await expect(editor.locator('h1')).toHaveText('笔记标题');
  await expect(editor.locator('strong')).toHaveText('正文');
  expect(await back(page)).toBe(true);
  const entry = page.locator('.notes-library-row').filter({ hasText: '导入测试' });
  await expect(entry).toContainText('含有中文。');
  await entry.tap();
  await expect(editor.locator('strong')).toHaveText('正文');
  await expect(editor).toContainText('含有中文。');
});

test('打开空白笔记时等待慢速草稿，初始化段落不会覆盖草稿', async ({ page }) => {
  await open(page, 'notes', '?directoryCount=1&slowDraft');
  await expect(page.getByLabel('笔记标题')).toBeVisible();
  await page.evaluate(() => {
    const fixture = (window as any).noteFixture;
    fixture.store.set('draft.notes.directory-0', {
      title: '上次未保存的笔记',
      version: 1,
      content: structuredClone(fixture.documents[0].content),
    });
  });
  expect(await back(page)).toBe(true);
  await page.locator('.notes-library-row').filter({ hasText: '性能验证笔记 0000' }).tap();
  await expect(page.getByLabel('笔记标题')).toHaveValue('上次未保存的笔记');
  await expect(page.locator('.tiptap').first()).toContainText('第一段可以独立设置格式');
  expect(await back(page)).toBe(true);
  await expect(
    page.locator('.notes-library-row').filter({ hasText: '上次未保存的笔记' }),
  ).toContainText('第二段保留自己的修订号');
});

test('手机返回先离开历史记录，再从编辑器回到笔记列表', async ({ page }) => {
  await open(page, 'notes');
  const title = page.getByLabel('笔记标题');
  await expect(title).toBeVisible();
  await page.getByRole('button', { name: '查看历史记录' }).tap();
  const history = page.getByRole('region', { name: '笔记历史记录' });
  await expect(history).toBeVisible();
  await expect(history.getByRole('button', { name: '还原此历史记录' })).toBeInViewport();
  await fitted(page);
  expect(await back(page)).toBe(true);
  await expect(history).toHaveCount(0);
  await expect(title).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(page.locator('.notes-library-row').first()).toBeVisible();
});

test('手机轻触任务打开编辑，标题与日期分行，未提交的新任务能恢复', async ({ page }) => {
  await open(page, 'task-list');
  const row = page.locator('.task-list-row').first();
  const title = row.getByRole('button', {
    name: '整理上周的项目资料',
    exact: true,
  });
  await expect(title).toBeVisible();
  expect((await row.locator('.task-list-row-meta').boundingBox())!.y).toBeGreaterThan(
    (await title.boundingBox())!.y,
  );
  await title.tap();
  await expect(page.getByRole('dialog', { name: '编辑任务' })).toBeVisible();
  const choices = page.locator('.task-priority-choice');
  await expect(choices).toHaveCount(4);
  for (const theme of ['light', 'dark']) {
    await page.locator('html').evaluate((el, value) => el.setAttribute('data-theme', value), theme);
    const first = choices.first();
    await expect(first).toHaveCSS(
      'background-color',
      theme === 'dark' ? 'rgb(48, 53, 62)' : 'rgb(241, 242, 244)',
    );
    await expect(first.locator('[data-slot="label"]')).toHaveCSS(
      'color',
      theme === 'dark' ? 'rgb(237, 240, 244)' : 'rgb(32, 33, 36)',
    );
  }
  for (const choice of await choices.all()) {
    const rect = (await choice.boundingBox())!;
    expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
  }
  await choices.first().tap();
  await expect(choices.first()).toHaveAttribute('data-selected', 'true');
  await fitted(page);
  await page.setViewportSize({ width: 320, height: 344 });
  const save = page.getByRole('button', { name: '保存任务' });
  await expect(save).toBeInViewport();
  await expect(save).toHaveClass(/button--outline/);
  await expect(save).toHaveCSS('border-style', 'solid');
  await expect(choices.first()).not.toHaveClass(/button--outline/);
  await page.getByText('取消', { exact: true }).tap();
  await page.setViewportSize({ width: 320, height: 636 });
  const navigation = page.getByRole('button', { name: '展开分类导航' });
  await expect(navigation).toHaveClass(/button--ghost/);
  await navigation.tap();
  expect(await back(page)).toBe(true);
  await page.getByRole('button', { name: '新建任务' }).tap();
  const draft = page.locator('#task-form textarea').first();
  await draft.fill('保留草稿');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('draft.task_list.new')))
    .toContain('保留草稿');
  await page.reload();
  await page.getByRole('button', { name: '新建任务' }).tap();
  await expect(draft).toHaveValue('保留草稿');
});

test('手机碎片笔记可以点按编辑并保留标签导航', async ({ page }) => {
  await open(page, 'fragments');
  const record = page.getByRole('button', { name: '记录笔记' });
  await expect(record).toBeInViewport();
  await expect(record).not.toHaveAttribute('title', /Ctrl/);
  const composer = page.getByRole('textbox', { name: '碎片笔记内容' });
  await composer.fill('随手记录');
  await expect(record).toBeEnabled();
  await record.tap();
  await expect(page.locator('.fragment-card')).toHaveCount(3);
  await expect(composer).toHaveText('');
  const toggle = page.getByRole('button', { name: '切换标签栏' });
  await toggle.tap();
  expect(await back(page)).toBe(true);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: '编辑笔记', exact: true }).first().tap();
  const save = page.getByRole('button', { name: '保存笔记' });
  await expect(save).toHaveClass(/button--outline/);
  await expect(page.getByRole('button', { name: '取消', exact: true })).toHaveClass(
    /button--outline/,
  );
  await expect(toggle).toHaveClass(/button--ghost/);
  for (const width of [320, 390, 412]) {
    await page.setViewportSize({ width, height: 636 });
    await expect(save).toBeInViewport({ ratio: 1 });
    const toolbar = page.locator('.is-editing .fragment-tools');
    expect(await toolbar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(toolbar.getByRole('button', { name: '引用' })).toBeInViewport({
      ratio: 1,
    });
    await fitted(page);
  }
  expect(await back(page)).toBe(true);
  await expect(page.getByRole('button', { name: '编辑笔记', exact: true }).first()).toBeVisible();
});

test('订阅卡片仅给续费操作加线框，更多菜单与分类标签保留原样', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'services',
      JSON.stringify([
        {
          id: 'manual',
          name: '示例订阅',
          category: '其他',
          price_minor: 1501,
          currency: 'CNY',
          status: 'active',
          billing_cycle: 'month',
          start_date: '2026-01-01',
          next_billing_date: '2026-09-04',
          auto_renew: 0,
        },
      ]),
    );
  });
  await open(page, 'subscriptions');
  const renew = page.getByRole('button', { name: '为示例订阅续费' });
  await expect(renew).toHaveClass(/button--outline/);
  await expect(renew).toHaveCSS('border-style', 'solid');
  await expect(renew).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('button', { name: '示例订阅更多操作' })).toHaveClass(/button--ghost/);
  await expect(page.getByRole('tab', { name: '续费日历' })).not.toHaveClass(/button--outline/);
  await fitted(page);
});

async function newSubscription(page: Page) {
  await open(page, 'subscriptions');
  await page.getByRole('button', { name: '添加订阅' }).tap();
  const dialog = page.getByRole('dialog');
  const custom = dialog.getByRole('button', { name: '自定义', exact: true });
  await expect(custom).toBeInViewport({ ratio: 1 });
  await custom.tap();
  return dialog;
}

test('订阅开始日期可留空，已填写的日期才参与先后顺序校验', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  const dialog = await newSubscription(page);
  await dialog.getByRole('textbox', { name: '服务名称', exact: true }).fill('已到期的会员');
  const next = dialog.locator('input[aria-label="到期日期"]');
  await expect(next).toHaveJSProperty('required', true);
  await next.fill('2026-08-31');
  const details = dialog.getByRole('button', { name: '更多设置' });
  await details.tap();
  const start = dialog.locator('input[aria-label="开始日期"]');
  const trial = dialog.locator('input[aria-label="试用结束"]');
  const save = dialog.getByRole('button', { name: '保存订阅' });
  await expect(start).toHaveValue('');
  await expect(start).toHaveJSProperty('required', false);
  await start.fill('2026-09-01');
  await save.tap();
  await expect(dialog.getByRole('alert')).toHaveText('到期日期不能早于开始日期。');
  await start.fill('');
  await trial.fill('2026-09-01');
  await save.tap();
  await expect(dialog.getByRole('alert')).toHaveText('试用结束日期不能晚于到期日期。');
  await trial.fill('2026-08-20');
  await details.tap();
  await save.tap();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: '编辑已到期的会员' }).tap();
  await expect(save).toBeInViewport({ ratio: 1 });
  await details.tap();
  await expect(start).toHaveValue('');
  await expect(next).toHaveValue('2026-08-31');
  await expect(trial).toHaveValue('2026-08-20');
  await save.tap();
  await expect(dialog).toBeHidden();
  const rows = await page.evaluate(() => JSON.parse(sessionStorage.getItem('services')!));
  expect(rows).toMatchObject([{ start_date: '', next_billing_date: '2026-08-31' }]);
});

test('订阅折叠面板为各输入框完整保留焦点高亮且与主要字段对齐', async ({ page }) => {
  const dialog = await newSubscription(page);
  const next = dialog.locator('input[type=date]').first();
  const bounds = (await next.boundingBox())!;
  await dialog.getByRole('button', { name: '更多设置' }).tap();
  const clip = dialog.locator('[data-slot="disclosure-content"]');
  const category = clip.getByRole('textbox', { name: '分类', exact: true });
  await category.fill('视频娱乐');
  await expect(category).toBeFocused();
  const fields = clip.locator('input:not([type=hidden]), textarea, .select__trigger');
  for (const field of await fields.all()) {
    if (!(await field.isVisible())) continue;
    const box = (await field.boundingBox())!;
    const area = (await clip.boundingBox())!;
    expect(box.x).toBeCloseTo(bounds.x, 0);
    expect(box.width).toBeCloseTo(bounds.width, 0);
    expect(box.x - area.x).toBeGreaterThanOrEqual(2);
    expect(area.x + area.width - box.x - box.width).toBeGreaterThanOrEqual(2);
    expect(area.y + area.height - box.y - box.height).toBeGreaterThanOrEqual(2);
  }
  await fitted(page);
});

test('订阅日历返回总览，键盘弹出后仍可提交订阅', async ({ page }) => {
  await open(page, 'subscriptions');
  await page.getByRole('tab', { name: '续费日历' }).tap();
  await expect(page.getByRole('button', { name: '下个月' })).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(page.getByRole('tab', { name: '订阅总览' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('当前无任何订阅')).toBeInViewport();
  await page.getByRole('button', { name: '添加订阅' }).tap();
  const dialog = page.getByRole('dialog', { name: '添加订阅' });
  const custom = dialog.getByRole('button', { name: '自定义', exact: true });
  await expect(custom).toBeInViewport({ ratio: 1 });
  await custom.tap();
  await dialog.getByRole('textbox', { name: '服务名称', exact: true }).fill('移动订阅');
  const amount = dialog.getByRole('textbox', { name: '费用', exact: true });
  await amount.fill('15');
  await amount.blur();
  const increase = dialog.getByRole('button', { name: '增加费用' });
  const decrease = dialog.getByRole('button', { name: '减少费用' });
  for (const control of [increase, decrease]) {
    const box = (await control.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  expect((await amount.boundingBox())!.width).toBeGreaterThanOrEqual(76);
  await increase.tap();
  await expect(amount).toHaveValue('15.01');
  await decrease.tap();
  await expect(amount).toHaveValue('15.00');
  await page.setViewportSize({ width: 320, height: 360 });
  const save = dialog.getByRole('button', { name: '保存订阅' });
  await expect(save).toBeInViewport({ ratio: 1 });
  await fitted(page);
  await save.tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('移动订阅', { exact: true }).first()).toBeVisible();
});

for (const [plugin, command, ready] of [
  ['notes', 'notes.search', '笔记标题'],
  ['subscriptions', 'subscriptions.new', '添加订阅'],
] as const) {
  test('手机搜索命令进入插件的对应操作 · ' + command, async ({ page }) => {
    await open(page, plugin);
    // The SDK accepts launch events only from the parent browsing context.
    await page.setContent(
      '<iframe src="/mobile.html?route=/notes%3Fid%3Dsample" title="插件" width="320" height="600"></iframe>',
    );
    const frame = page.frameLocator('iframe');
    await expect(
      plugin === 'notes' ? frame.getByLabel(ready) : frame.getByRole('button', { name: ready }),
    ).toBeVisible();
    if (plugin === 'notes') {
      await frame.getByRole('button', { name: '展开笔记侧栏' }).tap();
      await frame.getByRole('tab', { name: '大纲' }).tap();
      await frame.locator('.notes-close-sidebar').tap();
      await expect(frame.getByLabel('搜索笔记')).toBeHidden();
    }
    await page.locator('iframe').evaluate((element, command) => {
      (element as HTMLIFrameElement).contentWindow!.postMessage(
        { type: 'islune-plugin-launch', command },
        location.origin,
      );
    }, command);
    if (plugin === 'notes') {
      await expect(frame.locator('.phone-notes .phone-drawer')).toHaveAttribute(
        'data-open',
        'true',
      );
      await expect(frame.getByRole('searchbox', { name: '搜索笔记' })).toBeFocused();
    } else {
      await expect(frame.getByRole('dialog', { name: '添加订阅' })).toBeVisible();
    }
  });
}

test('侧滑标签抽屉保持碎片笔记正文位置，点选标签和遮罩都能关闭', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'fragments');
  const toggle = page.getByRole('button', { name: '切换标签栏' });
  const first = page.locator('.fragment-card').first();
  await expect(first).toBeVisible();
  const before = await first.boundingBox();
  await toggle.tap();
  const drawer = page.getByRole('dialog', { name: '笔记标签' });
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((el) => getComputedStyle(el).transitionProperty)).toContain(
    'transform',
  );
  await expect.poll(async () => Math.round((await drawer.boundingBox())!.x)).toBe(0);
  expect(await first.boundingBox()).toEqual(before);
  await drawer.getByRole('button', { name: /生活/ }).tap();
  await expect(first).toContainText('慢慢思考');
  await expect(drawer).toHaveCount(0);
  await toggle.tap();
  await expect(drawer).toBeVisible();
  await page.touchscreen.tap(305, 120);
  await expect(drawer).toHaveCount(0);
});

test('任务侧栏平滑移入，窄屏可以设置日期、重复和通知并在键盘上方保存', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'task-list');
  const nav = page.getByRole('button', { name: '展开分类导航' });
  await nav.tap();
  const panel = page.getByRole('dialog', { name: '任务分类导航' });
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((e) => getComputedStyle(e).transitionDuration)).not.toBe('0s');
  await panel.getByRole('button', { name: '月视图' }).tap();
  await expect(page.getByRole('group', { name: '任务月历' })).toBeVisible();
  await page.getByRole('button', { name: '新建任务' }).tap();
  const form = page.locator('#task-form');
  await expect(form).toBeVisible();
  await form.locator('textarea').first().fill('手机创建带日期的任务');
  // The calendar supplies the selected day. Clearing it must remove the optional time too.
  await expect(form.getByLabel('任务日期')).not.toHaveValue('');
  await form.getByLabel('任务时间').fill('11:25');
  await form.getByLabel('任务日期').fill('');
  await form.getByLabel('任务日期').blur();
  await expect(form.getByLabel('任务时间')).toHaveValue('');
  await expect(form.getByText('不设日期')).toBeVisible();
  await expect(form.getByText('先选日期')).toBeVisible();
  await expect(form.getByLabel('任务时间')).toBeDisabled();
  await form.getByLabel('任务日期').fill('2027-11-28');
  await expect(form.getByText('不设时间')).toBeVisible();
  await expect(form.getByText('不设日期')).toHaveCount(0);
  await form.getByLabel('任务时间').fill('16:45');
  await form.getByText('是否通知', { exact: true }).tap();
  await expect(form.locator('.task-reminders')).toBeVisible();
  await form.getByText('是否重复', { exact: true }).tap();
  await expect(form.locator('.task-repeat-fields')).toBeVisible();
  for (const [width, height] of [
    [320, 326],
    [390, 375],
    [640, 290],
    [320, 636],
  ]) {
    await page.setViewportSize({ width, height });
    await fitted(page);
    await expect(page.getByRole('button', { name: '保存任务' })).toBeInViewport({ ratio: 0.99 });
    expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 326 });
  await page.getByRole('button', { name: '保存任务' }).tap();
  await expect(form).toHaveCount(0);
  const result = await page.evaluate(() => (window as any).taskFixture.lastSave);
  expect(result.values).toMatchObject({
    title: '手机创建带日期的任务',
    due_date: '2027-11-28',
    due_time: '16:45',
    notify_enabled: 1,
  });
  expect(result.repeatRule).toBeTruthy();
});

test('自定义每周重复可以直接点星期文字，周期间隔和所选日期随任务保存', async ({ page }) => {
  await open(page, 'task-list');
  // Scroll the form before tapping. A retry with inline:end can dismiss the side sheet.
  async function tapField(target: Locator) {
    await target.scrollIntoViewIfNeeded();
    await target.tap({ scroll: 'none' });
  }
  await page.getByRole('button', { name: '新建任务' }).tap();
  await expect(page.locator('[data-slot="sheet-dialog"]')).toBeInViewport({ ratio: 1 });
  const form = page.locator('#task-form');
  await form.locator('textarea').first().fill('整理周报');
  await form.getByLabel('任务日期').fill('2027-11-29');
  await tapField(form.getByText('是否重复', { exact: true }));
  await tapField(form.getByRole('button', { name: /重复规则/ }));
  await tapField(page.getByRole('option', { name: '自定义', exact: true }));
  const interval = form.getByRole('textbox', { name: '每隔', exact: true });
  await interval.fill('2');
  await interval.blur();
  await tapField(form.getByRole('button', { name: /周期/ }));
  await tapField(page.getByRole('option', { name: '周', exact: true }));
  const days = form.locator('.task-weekdays');
  const targets = days.locator('[data-slot="checkbox-content"]');
  await expect(targets).toHaveCount(7);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 636 });
    await fitted(page);
    for (const target of await targets.all()) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  }
  for (const name of ['一', '五']) {
    await tapField(days.getByText(name, { exact: true }));
    await expect(days.getByRole('checkbox', { name, exact: true })).toBeChecked();
  }
  await page.getByRole('button', { name: '保存任务' }).tap();
  await expect(form).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).taskFixture.lastSave.repeatRule)).toBe(
    'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR',
  );
});

test('轻触子任务文字只切换完成状态，删除按钮单独操作', async ({ page }) => {
  await open(page, 'task-list');
  await page.getByRole('button', { name: '整理上周的项目资料', exact: true }).tap();
  await page.getByRole('button', { name: '备注与更多信息' }).tap();
  const title = '检查附件' + 'a'.repeat(60);
  const form = page.locator('#task-form');
  await form.getByRole('textbox', { name: '添加子任务' }).fill(title);
  await form.getByRole('button', { name: '添加', exact: true }).tap();
  const checkbox = form.getByRole('checkbox', { name: title, exact: true });
  await expect(checkbox).not.toBeChecked();
  await fitted(page);
  await form.getByText(title, { exact: true }).tap();
  await expect(checkbox).toBeChecked();
  await form.getByRole('button', { name: '删除子任务' }).tap();
  await expect(checkbox).toHaveCount(0);
  await expect(form).toBeVisible();
});

test('订阅概况并排显示扣费和占比，堆叠只遮住卡片底缘，展开后可以操作', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem('defaults', JSON.stringify({ defaultView: 'list' }));
    sessionStorage.setItem(
      'services',
      JSON.stringify(
        ['Spotify', 'Netflix', '自定义服务'].map((name, i) => ({
          id: 'service-' + i,
          name,
          category: ['音乐音频', '视频娱乐', '自定义'][i],
          price_minor: 1500 + 100 * i,
          currency: 'CNY',
          status: 'active',
          billing_cycle: i === 1 ? 'year' : 'month',
          next_billing_date: '2026-09-0' + (4 + i),
          auto_renew: i ? 1 : 0,
        })),
      ),
    );
  });
  await open(page, 'subscriptions');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const list = page.locator('.phone-service-list');
  const cards = list.locator('.phone-service');
  const titles = list.locator('.phone-stack-heading');
  await expect(list).toHaveAttribute('data-layout', 'stack');
  await expect(titles).toHaveCount(3);
  await expect(titles.nth(1)).toContainText('年付');
  await expect(titles.nth(1)).toContainText('¥16.00');
  await expect(titles.first()).toHaveAttribute('aria-expanded', 'false');
  await expect(titles.last()).toHaveAttribute('aria-expanded', 'true');
  const total = page.locator('.phone-cost .phone-sub-total');
  const chart = button('查看月均费用分类占比');
  await expect(total).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(total).toContainText('¥33.00');
  for (const [width, height] of [
    [320, 640],
    [390, 816],
    [740, 352],
  ]) {
    await page.setViewportSize({ width, height });
    const left = (await total.boundingBox())!;
    const right = (await chart.boundingBox())!;
    expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
    expect(Math.abs(left.y + left.height / 2 - right.y - right.height / 2)).toBeLessThan(2);
    expect(right.x + right.width).toBeLessThanOrEqual(width);
    const first = (await cards.first().boundingBox())!;
    const top = (await titles.first().boundingBox())!;
    const next = (await cards.nth(1).boundingBox())!;
    expect(next.y).toBeLessThan(first.y + first.height);
    expect(next.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
    expect(top.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await chart.tap();
  const dialog = page.getByRole('dialog', { name: '月均费用占比 · CNY' });
  await expect(dialog).toContainText('音乐音频');
  await expect(dialog).toContainText('视频娱乐');
  await dialog.getByRole('button', { name: '关闭' }).tap();
  await expect(button('为Spotify续费')).toBeHidden();
  await titles.first().tap();
  await expect(button('为Spotify续费')).toBeVisible();
  await button('Spotify更多操作').tap();
  await expect(page.getByText('续订一个周期', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await button('编辑Spotify').tap();
  await expect(page.getByRole('dialog', { name: '编辑订阅' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).tap();
  await titles.first().tap();
  await expect(button('为Spotify续费')).toBeHidden();
  for (const theme of ['light', 'dark']) {
    await page.locator('html').evaluate((el, value) => el.setAttribute('data-theme', value), theme);
    for (const view of ['卡片视图', '堆叠视图']) {
      await button(view).tap();
      const colors = await cards.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundImage),
      );
      expect(
        colors.every((s) => s.includes('radial-gradient') && s.includes('linear-gradient')),
      ).toBe(true);
      expect(new Set(colors).size).toBe(3);
    }
  }
  await button('查看 7 天内到期的订阅').tap();
  await expect(page.getByRole('heading', { name: /即将到期/ })).toBeVisible();
  await button('筛选订阅').tap();
  await page.getByText('已暂停', { exact: true }).tap();
  await expect(cards).toHaveCount(0);
  await button('查看全部订阅').tap();
  await expect(cards).toHaveCount(3);
});

test('手机订阅长名称、多币种和月历不会横向溢出，搜索和切换布局保留筛选', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'services',
      JSON.stringify(
        ['很长很长的订阅服务名称和一个不换行的英文单词' + 'a'.repeat(40), '另一项订阅'].map(
          (name, i) => ({
            name,
            id: 'service-' + i,
            price_minor: i ? 1200 : 12999999,
            currency: i ? 'USD' : 'CNY',
            status: 'active',
            category: '测试类别',
            billing_cycle: 'month',
            start_date: '2026-01-01',
            next_billing_date: '2026-09-04',
            auto_renew: 1,
          }),
        ),
      ),
    ),
  );
  await open(page, 'subscriptions');
  const cards = page.locator('.phone-service');
  await expect(cards).toHaveCount(2);
  await page.locator('.phone-stack-heading').first().tap();
  for (const [width, height] of [
    [320, 640],
    [390, 800],
    [740, 352],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page
          .locator(
            '.phone-sub-inner,.phone-service,.phone-stack-heading,.phone-sub-total,.phone-stack-price',
          )
          .evaluateAll((elements) => elements.every((e) => e.scrollWidth <= e.clientWidth + 1)),
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 636 });
  await page.getByRole('button', { name: '搜索订阅', exact: true }).tap();
  await page.getByRole('searchbox', { name: '搜索订阅' }).fill('另一项');
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: '卡片视图' }).tap();
  await expect(page.locator('.phone-service-list')).toHaveAttribute('data-layout', 'cards');
  await page.getByRole('tab', { name: '续费日历' }).tap();
  await page.locator('[data-day="2026-09-04"]').tap();
  await expect(page.getByRole('button', { name: '查看整月' })).toBeVisible();
  await expect(page.locator('.phone-sub-event')).toHaveCount(2);
  await expect(page.locator('.phone-sub-inner').last()).toBeInViewport();
  expect(await back(page)).toBe(true);
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('另一项');
  expect(await back(page)).toBe(true);
  await expect(page.getByRole('searchbox', { name: '搜索订阅' })).toBeHidden();
  await expect(cards).toHaveCount(2);
});

test('堆叠卡片支持键盘和减少动态效果，分类明细在窄屏完整显示大额数字', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-03T05:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'services',
      JSON.stringify(
        ['美团', 'GitHub', '试用服务', '自定义订阅', '暂停的服务'].map((name, index) => ({
          id: 'sub-' + index,
          name,
          price_minor: index === 0 ? 12999999 : 300,
          currency: 'CNY',
          category: index === 0 ? '生活服务' : '分类' + index,
          billing_cycle: 'month',
          billing_interval: index === 1 ? 3 : 1,
          status: index === 4 ? 'paused' : 'active',
          next_billing_date: '2026-09-0' + (index + 4),
          auto_renew: 1,
        })),
      ),
    );
  });
  await open(page, 'subscriptions');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const first = page.locator('.phone-service').first();
  const head = first.locator('.phone-stack-heading');
  await expect(page.locator('.phone-stack-heading').nth(1)).toContainText('季付');
  await expect(page.locator('.phone-stack-heading').last()).toContainText('已暂停');
  await head.press('Space');
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await expect(button('编辑美团')).toBeVisible();
  expect(
    await first
      .locator('[data-slot="disclosure-content"]')
      .evaluate((el) => el.getAnimations().filter((a) => a.playState === 'running').length),
  ).toBe(0);
  await head.press('Enter');
  await expect(head).toBeFocused();
  await expect(button('编辑美团')).toBeHidden();
  await button('查看月均费用分类占比').tap();
  const line = page.locator('.sub-details > div').first();
  await expect(line).toContainText('生活服务');
  await expect(line).toContainText('¥129,999.99');
  expect(
    await line.evaluate((el) => {
      const title = el.querySelector('strong')!;
      const price = el.querySelector('b')!;
      const a = title.getBoundingClientRect(),
        b = price.getBoundingClientRect();
      return (
        a.right <= b.left &&
        a.height === b.height &&
        price.clientWidth >= price.scrollWidth &&
        el.clientWidth >= el.scrollWidth
      );
    }),
  ).toBe(true);
});

test('手机笔记底栏直接编辑段落和文字，保存再打开仍保留格式', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page, 'notes');
  const editor = page.locator('.notes-editor .tiptap');
  const bar = page.getByRole('toolbar', { name: '笔记格式' });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(bar).toBeInViewport({ ratio: 1 });
  await editor.locator('p').first().tap();
  await editor
    .locator('p')
    .first()
    .evaluate((p) => {
      const text = p.firstChild!;
      window.getSelection()!.setBaseAndExtent(text, 0, text, 4);
    });
  await expect
    .poll(() =>
      editor.evaluate(
        (e) => (e as any).editor.state.selection.to - (e as any).editor.state.selection.from,
      ),
    )
    .toBe(4);
  await expect(page.locator('.note-inline-menu, .note-block-marker')).toHaveCount(0);
  await button('段落格式').tap();
  await expect(editor).toBeFocused();
  await button('H2 二级标题').tap();
  await button('加粗').tap();
  await expect(editor).toBeFocused();
  await button('文字格式').tap();
  await expect(editor).toBeFocused();
  await button('下划线').tap();
  await expect(editor).toBeFocused();
  await expect(editor.locator('h2 strong u')).toHaveText('第一段可');
  await button('段落格式').tap();
  await button('居中对齐').tap();
  await expect(editor.locator('h2')).toHaveCSS('text-align', 'center');
  await editor.locator('p').last().tap();
  await button('段落格式').tap();
  await button('任务列表').tap();
  await expect(editor).toBeFocused();
  await expect(editor.locator('ul[data-type="taskList"] > li')).toContainText(
    '第二段保留自己的修订号',
  );
  await button('撤销').tap();
  await expect(editor.locator('ul[data-type="taskList"] > li')).toHaveCount(0);
  await button('重做').tap();
  await expect(editor.locator('ul[data-type="taskList"] > li')).toHaveCount(1);
  await button('段落格式').tap();
  expect(await back(page)).toBe(true);
  await expect(button('正文')).toBeHidden();
  await expect(editor).toBeVisible();
  await button('笔记列表').tap();
  await page.locator('.notes-library-row').first().tap();
  await expect(editor.locator('h2 strong u')).toHaveText('第一段可');
  await expect(editor.locator('h2')).toHaveCSS('text-align', 'center');
  await expect(editor.locator('ul[data-type="taskList"] > li')).toHaveCount(1);
  await button('锁定笔记').tap();
  await expect(bar).toBeHidden();
  await button('解锁笔记').tap();
  await expect(bar).toBeVisible();
  expect(errors).toEqual([]);
});

test('手机笔记侧栏从左侧覆盖正文，开合不中断滚动位置，短屏仍能换段落格式', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'notes', '?headingCount=80');
  const pane = page.locator('.notes-main');
  const editor = page.locator('.notes-editor .tiptap');
  const drawer = page.locator('.phone-drawer');
  const toggle = page.getByRole('button', { name: '展开笔记侧栏' });
  const rect = () =>
    editor.evaluate((e) => {
      const { left, top, width } = e.getBoundingClientRect();
      return { left, top, width, scroll: e.closest('.notes-main')!.scrollTop };
    });
  await expect(editor.locator('h2').first().or(editor.locator('h1').first()).first()).toBeVisible();
  await pane.evaluate((p) => {
    p.scrollTop = 485;
  });
  const origin = await rect();
  expect(origin.scroll).toBeGreaterThan(300);
  // Locator.tap scrolls a sticky element into the center before dispatching.
  // Tap the visible button in place, as Android does.
  const target = await toggle.boundingBox();
  await page.touchscreen.tap(target!.x + target!.width / 2, target!.y + target!.height / 2);
  await expect(drawer).toHaveAttribute('data-open', 'true');
  expect(await rect()).toEqual(origin);
  await expect(page.locator('.phone-panel')).toBeInViewport({ ratio: 1 });
  expect(await rect()).toEqual(origin);
  await page.touchscreen.tap(308, 194);
  await expect(drawer).toHaveAttribute('data-open', 'false');
  await expect(drawer).toBeHidden();
  expect(await rect()).toEqual(origin);
  await page.setViewportSize({ width: 320, height: 320 });
  await editor.evaluate((el) => {
    const editor = (el as any).editor;
    editor.commands.focus();
    editor.commands.setTextSelection(1);
  });
  const bar = page.getByRole('toolbar', { name: '笔记格式' });
  await page.getByRole('button', { name: '段落格式' }).tap();
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      editor.evaluate((e) => {
        const ed = (e as any).editor;
        const cursor = ed.view.coordsAtPos(ed.state.selection.head);
        return (
          cursor.bottom <=
            document.querySelector('.phone-note-tools')!.getBoundingClientRect().top &&
          cursor.top >=
            document.querySelector('.phone-note-header')!.getBoundingClientRect().bottom - 1
        );
      }),
    )
    .toBe(true);
  await page.getByRole('button', { name: '正文', exact: true }).tap();
  await expect(editor.locator(':scope > p').first()).toBeVisible();
  await fitted(page);
});

test('手机笔记可以从底栏创建表格，调整行列与单元格后删除', async ({ page }) => {
  await open(page, 'notes');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const table = page.locator('.tiptap table');
  await button('插入').tap();
  await button('插入表格').tap();
  await expect(table.locator('tr')).toHaveCount(3);
  await button('在下方插入行').tap();
  await expect(table.locator('tr')).toHaveCount(4);
  await button('在右侧插入列').tap();
  await expect(table.locator('tr').first().locator('th,td')).toHaveCount(4);
  await button('单元格居中对齐').tap();
  await expect(button('单元格居中对齐')).toHaveAttribute('aria-pressed', 'true');
  await button('删除表格').tap();
  await expect(table).toHaveCount(0);
  await expect(button('段落格式')).toBeVisible();
  await fitted(page);
});

async function settingsPanel(page: Page, plugin: string) {
  const source = join(root, 'plugins/official', plugin);
  const settings = JSON.parse(await readFile(join(source, 'settings.json'), 'utf8'));
  const { id, name } = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
  await page.addInitScript(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        invoke: async (
          command: string,
          args: {
            operation?: string;
            changes?: Record<string, unknown>;
            payload?: { name?: string };
          },
        ) => {
          if (command === 'plugin_settings_get') return {};
          if (command === 'plugin_settings_save') {
            document.documentElement.dataset.savedOptions = JSON.stringify(args.changes);
            return args.changes;
          }
          if (command === 'database_request' && args.operation === 'count') return { count: 1218 };
          if (command === 'database_request' && args.payload?.name === 'inventory') {
            return {
              items: [
                {
                  id: 'sample',
                  title: '很长的一篇笔记' + '12345'.repeat(8),
                  count: 107,
                  lastSnapshot: '2026-12-18T13:14:00.000Z',
                },
              ],
              hasMore: false,
            };
          }
          throw new Error('Unexpected settings request ' + command);
        },
      },
    });
  });
  await open(
    page,
    plugin,
    '?settings=' +
      encodeURIComponent(
        JSON.stringify({
          plugin: { id, name, settings },
          title: name + '设置',
        }),
      ),
  );
  await expect(page.locator('.phone-settings')).toBeVisible();
}

test('订阅默认布局在手机上显示堆叠，保存时兼容已有列表偏好', async ({ page }) => {
  await settingsPanel(page, 'subscriptions');
  const panel = page.locator('.phone-settings');
  await panel
    .locator('.setting-row')
    .filter({ hasText: '默认布局' })
    .locator('.islune-select')
    .tap();
  await expect(page.getByRole('option', { name: '列表', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: '堆叠', exact: true }).tap();
  await panel.getByRole('button', { name: '保存', exact: true }).tap();
  await expect(panel.getByRole('status')).toHaveText('已保存');
  expect(JSON.parse((await page.locator('html').getAttribute('data-saved-options'))!)).toEqual({
    defaultView: 'list',
  });
});

for (const [plugin, label, key, value] of [
  ['notes', '正文最大宽度（px）', 'typography.width', 821],
  ['task-list', '已完成任务保留上限', 'completedLimit', 1001],
  ['fragments', '正文字号（px）', 'fontSize', 15],
  ['subscriptions', '默认扣费间隔', 'defaultInterval', 2],
] as const) {
  test(plugin + ' 手机插件设置在窄屏保持行内控件，数字完整且可单独保存', async ({ page }) => {
    await settingsPanel(page, plugin);
    const panel = page.locator('.phone-settings');
    await expect(panel).not.toContainText(/Ctrl|Cmd|快捷键/);
    const stepper = panel.getByRole('button', {
      name: '增加' + label,
      exact: true,
    });
    await expect(stepper).toBeEnabled();
    for (const [width, height] of [
      [384, 756],
      [320, 636],
      [320, 318],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(panel.locator('.islune-sheet-footer')).toBeInViewport({
        ratio: 1,
      });
      await fitted(page);
      const failures = await panel.locator('.setting-row').evaluateAll((rows) =>
        rows
          .filter((row) => {
            const [title, control] = Array.from(row.children);
            if (!title || !control) return true;
            const a = title.getBoundingClientRect(),
              b = control.getBoundingClientRect();
            return (
              Math.abs(a.top + a.height / 2 - b.top - b.height / 2) > 2 ||
              row.scrollWidth > row.clientWidth + 1 ||
              Array.from(row.querySelectorAll('.numeric-field-group input')).some(
                (input) => input.clientWidth < 50 || input.scrollWidth > input.clientWidth + 1,
              )
            );
          })
          .map((row) => row.textContent?.slice(0, 15)),
      );
      expect(failures).toEqual([]);
    }
    await stepper.tap();
    await panel.getByRole('button', { name: '保存', exact: true }).tap();
    await expect(panel.getByRole('status')).toHaveText('已保存');
    expect(JSON.parse((await page.locator('html').getAttribute('data-saved-options'))!)).toEqual({
      [key]: value,
    });
    await page.setViewportSize({ width: 320, height: 636 });
    if (plugin === 'notes') {
      await panel.getByRole('button', { name: '管理', exact: true }).tap();
      const snapshots = page.getByRole('list', { name: '笔记历史快照' });
      await expect(snapshots).toContainText('107 份快照');
      await snapshots.getByText(/很长的一篇笔记/).tap();
      await expect(page.getByText('已选 1 篇笔记')).toBeVisible();
      await expect(page.getByRole('button', { name: '删除所选快照' })).toBeEnabled();
      await fitted(page);
      await page.keyboard.press('Escape');
      await expect(snapshots).toHaveCount(0);
      await expect(panel).toBeVisible();
    }
    if (plugin === 'task-list') {
      await panel
        .locator('.setting-row')
        .filter({ hasText: '自动清理已完成任务' })
        .locator('[data-slot=switch-control]')
        .tap();
      await panel
        .locator('.setting-row')
        .filter({ hasText: '超出上限时' })
        .locator('.select__trigger')
        .tap();
      await page.getByRole('option', { name: '永久删除' }).tap();
      await panel.getByRole('button', { name: '保存', exact: true }).tap();
      await expect(page.getByText(/当前超出上限 217 项/)).toBeVisible();
      await page.getByRole('button', { name: '取消', exact: true }).last().tap();
      await expect(panel.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
      expect(await page.locator('html').getAttribute('data-saved-options')).toBe(
        '{"completedLimit":1001}',
      );
    }
  });
}
