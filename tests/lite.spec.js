/**
 * The Safari edition, exercised in Chromium: same files, same APIs, minus the
 * sidebar neither has. It covers the logic, not Safari's own behaviour.
 */
const http = require('http');
const https = require('https');
const path = require('path');
const { test: base, expect, chromium } = require('@playwright/test');

const selfSigned = require('./self-signed');

const ROOT = path.join(__dirname, '..');

const test = base.extend({
  /** Stands in for https://chatgpt.com, which auto-fill knows. */
  ai: async ({}, use) => {
    const ai = { body: '<textarea rows="4" cols="40"></textarea>' };
    const server = https.createServer(selfSigned(), (req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<!doctype html><title>AI</title>${ai.body}`);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    ai.port = server.address().port;
    await use(ai);
    server.close();
    server.closeAllConnections();
  },
  context: async ({ ai }, use) => {
    const dir = path.join(ROOT, 'dist', 'safari');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${dir}`,
        `--load-extension=${dir}`,
        '--no-proxy-server',
        '--ignore-certificate-errors',
        `--host-resolver-rules=MAP chatgpt.com:443 127.0.0.1:${ai.port}`,
      ],
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] || await context.waitForEvent('serviceworker'));
  },
  site: async ({}, use) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' });
      res.end(`<!doctype html><title>${req.url}</title><p>page ${req.url}</p>`);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    await use(`http://127.0.0.1:${server.address().port}`);
    server.close();
    server.closeAllConnections();
  },
  launcher: async ({ page, worker, site }, use) => {
    // view=sidebar keeps the page from closing itself after a click.
    await page.goto(new URL('launcher.html?view=sidebar', worker.url()).toString());
    await expect(page.locator('#pins li')).toHaveCount(3);
    await page.evaluate((u) => chrome.storage.local.set({ aiProvider: `${u}/ai` }), site);
    await page.reload();
    await expect(page.locator('#pins li')).toHaveCount(3);
    await use(page);
  },
});

async function addPin(launcher, url) {
  const before = await launcher.locator('#pins li').count();
  await launcher.locator('#add-url').fill(url);
  await launcher.locator('#add-form button').click();
  await expect(launcher.locator('#pins li')).toHaveCount(before + 1);
}

test('pins open in one reused companion window', async ({ launcher, context, site }) => {
  await addPin(launcher, `${site}/one`);
  await addPin(launcher, `${site}/two`);

  const [companion] = await Promise.all([
    context.waitForEvent('page'),
    launcher.locator('#pins .site').nth(3).click(),
  ]);
  await expect(companion.locator('p')).toHaveText('page /one');

  const pages = context.pages().length;
  await launcher.locator('#pins .site').nth(4).click();
  await expect(companion.locator('p')).toHaveText('page /two');
  expect(context.pages().length).toBe(pages);

  // Closing it must not break the next click.
  await companion.close();
  const [again] = await Promise.all([
    context.waitForEvent('page'),
    launcher.locator('#pins .site').nth(3).click(),
  ]);
  await expect(again.locator('p')).toHaveText('page /one');
});

test('a prompt is shown for review, then copied', async ({ launcher, context, worker, site }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await worker.evaluate(() => chrome.storage.session.set({ aiHandoff: { prompt: 'Explain <b>this</b>' } }));
  await launcher.goto(new URL('launcher.html?view=prompt', worker.url()).toString());
  await expect(launcher.locator('#prompt-text')).toHaveValue('Explain <b>this</b>');

  const [companion] = await Promise.all([
    context.waitForEvent('page'),
    launcher.locator('#prompt-send').click(),
  ]);
  await expect(companion.locator('p')).toHaveText('page /ai');
  // Page text is not kept once it has been handed over.
  expect(await worker.evaluate(() => chrome.storage.session.get('aiHandoff'))).toEqual({});
});

test('workspaces keep separate pins and ask before deleting', async ({ launcher, site }) => {
  await launcher.locator('summary', { hasText: 'New workspace' }).click();
  await launcher.locator('#workspace-name').fill('Work');
  await launcher.locator('#workspace-form button').click();
  await expect(launcher.locator('#no-pins')).toBeVisible();
  await addPin(launcher, `${site}/work`);

  await launcher.locator('#workspace').selectOption({ label: 'General' });
  await expect(launcher.locator('#pins li')).toHaveCount(3);
  await launcher.locator('#workspace').selectOption({ label: 'Work' });
  await expect(launcher.locator('#pins li')).toHaveCount(1);

  await launcher.locator('#workspace-delete').click();
  await expect(launcher.locator('#workspace option')).toHaveCount(2);
  await launcher.locator('#workspace-delete').click();
  await expect(launcher.locator('#workspace option')).toHaveCount(1);
});

test('rejects addresses that are not websites', async ({ launcher }) => {
  for (const bad of ['javascript:alert(1)', 'not a url', 'chrome://settings']) {
    await launcher.locator('#add-url').fill(bad);
    await launcher.locator('#add-form button').click();
    await expect(launcher.locator('#status')).toHaveText('Please enter a valid address.');
    await expect(launcher.locator('#pins li')).toHaveCount(3);
  }
});

test.describe('auto-fill', () => {
  const deliver = (launcher, prompt) => launcher.evaluate((p) =>
    chrome.runtime.sendMessage({ type: 'deliver', prompt: p }), prompt);

  test.beforeEach(async ({ launcher }) => {
    await launcher.evaluate(() => chrome.storage.local.set({ aiProvider: 'https://chatgpt.com/' }));
  });

  test('fills the companion window, again and again, but no normal tab', async ({ launcher, context }) => {
    const tab = await context.newPage();
    await tab.goto('https://chatgpt.com/');

    const [companion] = await Promise.all([context.waitForEvent('page'), deliver(launcher, 'first\n\nprompt')]);
    await expect(companion.locator('textarea')).toHaveValue('first\n\nprompt');
    await deliver(launcher, 'second');
    await expect(companion.locator('textarea')).toHaveValue('second');

    await tab.reload();
    await tab.waitForTimeout(700);
    await expect(tab.locator('textarea')).toHaveValue('');
  });

  test('shows the prompt for copying when there is no message box', async ({ launcher, context, ai }) => {
    ai.body = '<h1>Please log in</h1>';
    const [companion] = await Promise.all([context.waitForEvent('page'), deliver(launcher, 'hello')]);
    await expect(companion.locator('#prompt-text')).toHaveValue('hello', { timeout: 14000 });
  });
});

test('prompts can be edited in the launcher, but run only from the popup', async ({ launcher, worker }) => {
  await launcher.locator('#prompts-section summary').click();
  await launcher.locator('.prompt-new').click();
  await launcher.locator('.prompt-title').fill('French');
  await launcher.locator('.prompt-text').fill('Translate into French.');
  await launcher.locator('.prompt-save').click();
  await expect(launcher.locator('.prompt-list li')).toHaveCount(6);
  await expect(launcher.locator('.prompt-list button.prompt-run')).toHaveCount(0);

  await launcher.goto(new URL('launcher.html', worker.url()).toString());
  await launcher.locator('#prompts-section summary').click();
  await expect(launcher.locator('.prompt-list button.prompt-run').last()).toHaveText('French');
});
