const http = require('http');
const { test, expect, openPanel, seedStorage } = require('./fixtures');

/** Opens the panel's prompt library, with an AI that auto-fill does not know. */
async function openLibrary(page, extensionId, values = {}) {
  await seedStorage(page, extensionId, { aiProvider: 'http://127.0.0.1:9/', pinnedSites: [], ...values });
  await openPanel(page, extensionId);
  await page.locator('#prompts-btn').click();
  await expect(page.locator('#prompts-modal')).toBeVisible();
}
const names = (page) => page.locator('.prompt-list .prompt-run');

test('starts with examples, and can add, edit and delete', async ({ page, extensionId }) => {
  await openLibrary(page, extensionId);
  await expect(names(page)).toHaveCount(5);

  await page.locator('.prompt-new').click();
  await page.locator('.prompt-title').fill('  <b>French</b> & more ');
  await page.locator('.prompt-text').fill('Translate into French.');
  await page.locator('.prompt-save').click();
  await expect(names(page)).toHaveCount(6);
  await expect(names(page).last()).toHaveText('<b>French</b> & more');

  await page.locator('.prompt-edit').last().click();
  await expect(page.locator('.prompt-text')).toHaveValue('Translate into French.');
  await page.locator('.prompt-title').fill('French');
  await page.locator('.prompt-save').click();
  await expect(names(page).last()).toHaveText('French');

  // Survives a restart of the panel, and can be removed.
  await openPanel(page, extensionId);
  await page.locator('#prompts-btn').click();
  await expect(names(page).last()).toHaveText('French');
  await page.locator('.prompt-edit').last().click();
  await page.locator('.prompt-delete').click();
  await expect(names(page)).toHaveCount(5);
});

test('an empty name is refused, and an emptied library offers the examples', async ({ page, extensionId }) => {
  await openLibrary(page, extensionId, { promptLibrary: [] });
  await expect(names(page)).toHaveCount(0);
  await page.locator('.prompt-new').click();
  await page.locator('.prompt-title').fill('   ');
  await page.locator('.prompt-text').fill('Something');
  await page.locator('.prompt-save').click();
  await expect(page.locator('.prompt-form [role=alert]')).toHaveText('A prompt needs a name and a text.');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Add the examples back' }).click();
  await expect(names(page)).toHaveCount(5);
});

test('fills placeholders once, and only from the template', async ({ page, extensionId }) => {
  await openPanel(page, extensionId);
  const built = await page.evaluate(() => {
    const target = { text: 'price $& {{url}} $1', title: 'T', url: 'https://x.example/' };
    const { build } = globalThis.SidekickPrompts;
    return [build('Say {{text}} from {{title}} at {{url}}', target), build('Translate.', target)];
  });
  expect(built).toEqual([
    'Say price $& {{url}} $1 from T at https://x.example/',
    'Translate.\n\n"""\nprice $& {{url}} $1\n"""',
  ]);
});

test.describe('running on a page', () => {
  let server;
  let article;
  test.beforeEach(async () => {
    server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><title>Article</title><p id="a">Whole page.</p><p id="b">Just this.</p><textarea>field text</textarea>');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    article = `http://127.0.0.1:${server.address().port}/`;
  });
  test.afterEach(() => { server.close(); server.closeAllConnections(); });

  const PROMPTS = [{ id: 'p1', title: 'French', text: 'Translate into French.' }];

  test('uses the selection, else the whole page', async ({ page, context, extensionId }) => {
    await openLibrary(page, extensionId, { promptLibrary: PROMPTS });
    const tab = await context.newPage();
    await tab.goto(article);

    const run = async () => {
      // The panel is a background tab here, so click without Playwright's
      // help, which would bring it to the front.
      await page.evaluate(() => {
        window.built = null;
        window.realForTab ??= globalThis.SidekickPrompts.forTab;
        globalThis.SidekickPrompts.forTab = async (...args) => (window.built = await window.realForTab(...args));
        document.querySelector('.prompt-list .prompt-run').click();
      });
      await expect.poll(() => page.evaluate(() => window.built)).toBeTruthy();
      return page.evaluate(() => window.built);
    };

    expect(await run()).toMatch(/^Translate into French\.\n\n"""\nWhole page\.\s+Just this\.\s+"""$/);
    await expect(page.locator('#prompts-modal')).toBeHidden();

    await tab.evaluate(() => getSelection().selectAllChildren(document.getElementById('b')));
    expect(await run()).toBe('Translate into French.\n\n"""\nJust this.\n"""');

    await tab.evaluate(() => { const t = document.querySelector('textarea'); t.focus(); t.setSelectionRange(0, 5); });
    expect(await run()).toBe('Translate into French.\n\n"""\nfield\n"""');
  });

  test('a right-clicked selection never turns into the whole page', async ({ page, context, serviceWorker, extensionId }) => {
    await seedStorage(page, extensionId, { promptLibrary: PROMPTS });
    const tab = await context.newPage();
    await tab.goto(article);
    const click = (info) => serviceWorker.evaluate(async ({ url, info }) => {
      const [t] = await chrome.tabs.query({ url });
      return globalThis.SidekickPrompts.forMenuClick(info, t.id);
    }, { url: article, info: { pageUrl: article, ...info } });

    // Selected inside a frame, say: only the browser knows the text.
    expect(await click({ menuItemId: 'prompt:p1', selectionText: 'framed words' })).toContain('"""\nframed words\n"""');
    expect(await click({ menuItemId: 'prompt:p1', selectionText: '   ' })).toBeNull();
    expect(await click({ menuItemId: 'ask-ai-selection', selectionText: 'framed words' }))
      .toBe(`Explain the following excerpt from "Article" (${article}):\n\n"""\nframed words\n"""`);
    expect(await click({ menuItemId: 'summarize-page' })).toContain('Whole page.');
    expect(await click({ menuItemId: 'prompt:gone' })).toBeNull();
  });

  test('window mode works on the browser window, not on itself', async ({ page, context, serviceWorker, extensionId }) => {
    await seedStorage(page, extensionId, { displayMode: 'window', promptLibrary: PROMPTS, pinnedSites: [], aiProvider: 'http://127.0.0.1:9/' });
    await page.goto(article);
    await page.bringToFront(); // over the welcome tab that opens on install
    const [win] = await Promise.all([
      context.waitForEvent('page'),
      serviceWorker.evaluate(() => globalThis.SidekickBackground.openSidekick()),
    ]);
    await win.locator('#add-btn').click();
    await win.locator('#add-current-tab-btn').click();
    await expect.poll(() => win.evaluate(() => chrome.storage.local.get('pinnedSites').then((r) => r.pinnedSites)))
      .toEqual([{ url: article, title: 'Article' }]);
    await win.locator('#prompts-btn').click();
    await names(win).first().click();
    await expect(win.locator('#toast')).toContainText(/Prompt copied|AI ready/);
  });
});
