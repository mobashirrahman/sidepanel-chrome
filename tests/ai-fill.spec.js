/**
 * Prompt auto-fill in the panel. chatgpt.com and friends are mapped to a local
 * https server, so the real manifest matches and framing rules are in play.
 */
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const { test: base, expect, openPanel, seedStorage, chromium, EXTENSION_PATH } = require('./fixtures');
const selfSigned = require('./self-signed');

const PROMPT = 'Summarize this:\n\n"""\nFirst line\n\nSecond <b>line</b>\n"""';

const test = base.extend({
  /** What the pretend AI site serves. Set `body` before opening the panel. */
  ai: async ({}, use) => {
    const ai = { body: '<textarea rows="4" cols="40"></textarea>' };
    const server = https.createServer(selfSigned(), (req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' });
      res.end(`<!doctype html><title>AI</title>${ai.body}`);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    ai.port = server.address().port;
    await use(ai);
    server.close();
    server.closeAllConnections();
  },
  context: async ({ ai }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--no-proxy-server',
        '--ignore-certificate-errors',
        `--host-resolver-rules=MAP chatgpt.com:443 127.0.0.1:${ai.port},MAP ai.example:443 127.0.0.1:${ai.port}`,
      ],
    });
    await use(context);
    await context.close();
  },
});

const handOff = (page, prompt = PROMPT) => page.evaluate((p) =>
  chrome.storage.local.set({ aiHandoff: { prompt: p, ts: Date.now() } }), prompt);
const aiFrame = (page) => page.frameLocator('#ai-frame');
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

async function start(page, extensionId, aiProvider = 'https://chatgpt.com/') {
  await seedStorage(page, extensionId, { aiProvider, pinnedSites: [] });
  await openPanel(page, extensionId);
}

test('fills a textarea once, after any draft, and does not send it', async ({ page, extensionId, ai }) => {
  ai.body = `<form><textarea rows="4" cols="40">my draft</textarea></form>
    <script>window.sent = 0; document.forms[0].onsubmit = () => { window.sent++; return false; };</script>`;
  await start(page, extensionId);
  await handOff(page);
  await expect(page.locator('#toast')).toHaveText('Prompt added. Check it, then press send.');
  await expect(aiFrame(page).locator('textarea')).toHaveValue(`my draft\n\n${PROMPT}`);
  expect(await aiFrame(page).locator('body').evaluate(() => window.sent)).toBe(0);
  // The page text does not linger in storage.
  expect(await page.evaluate(() => chrome.storage.local.get('aiHandoff'))).toEqual({});
});

test('fills a rich text box that appears late, ignoring hidden boxes', async ({ page, extensionId, ai }) => {
  ai.body = `<textarea style="position:absolute;opacity:0;width:300px;height:200px"></textarea><div id="root"></div>
    <script>setTimeout(() => {
      document.getElementById('root').innerHTML = '<div id="box" contenteditable="true" style="min-height:40px"></div>';
    }, 900);</script>`;
  await start(page, extensionId);
  await handOff(page);
  await expect(page.locator('#toast')).toHaveText('Prompt added. Check it, then press send.');
  await expect(aiFrame(page).locator('#box')).toContainText('Second <b>line</b>');
  await expect(aiFrame(page).locator('textarea')).toHaveValue('');
});

test('a prompt that opens the panel is filled in too', async ({ page, extensionId }) => {
  await seedStorage(page, extensionId, { aiProvider: 'https://chatgpt.com/', pinnedSites: [] });
  await page.goto('about:blank');
  const [worker] = page.context().serviceWorkers();
  await worker.evaluate((p) => chrome.storage.local.set({ aiHandoff: { prompt: p, ts: Date.now() } }), PROMPT);
  await openPanel(page, extensionId);
  await expect(aiFrame(page).locator('textarea')).toHaveValue(PROMPT);
});

test('drops a prompt that was left behind long ago', async ({ page, extensionId }) => {
  await start(page, extensionId);
  await page.evaluate(() => chrome.storage.local.set({ aiHandoff: { prompt: 'old page text', ts: Date.now() - 3600e3 } }));
  await expect.poll(() => page.evaluate(() => chrome.storage.local.get('aiHandoff'))).toEqual({});
  await expect(aiFrame(page).locator('textarea')).toHaveValue('');
});

test('only the panel in the same window takes a prompt', async ({ page, extensionId }) => {
  await start(page, extensionId);
  await page.evaluate(async (p) => {
    const { id } = await chrome.windows.getCurrent();
    await chrome.storage.local.set({ aiHandoff: { prompt: p, windowId: id + 1, ts: Date.now() } });
  }, PROMPT);
  await page.waitForTimeout(1000);
  await expect(aiFrame(page).locator('textarea')).toHaveValue('');
  await page.evaluate(async (p) => {
    const { id } = await chrome.windows.getCurrent();
    await chrome.storage.local.set({ aiHandoff: { prompt: p, windowId: id, ts: Date.now() } });
  }, PROMPT);
  await expect(aiFrame(page).locator('textarea')).toHaveValue(PROMPT);
});

test('copies instead when the page has no message box', async ({ page, context, extensionId, ai }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  ai.body = '<h1>Please log in</h1>';
  await start(page, extensionId);
  await handOff(page);
  await expect(page.locator('#toast')).toContainText('Prompt copied', { timeout: 18000 });
  expect(await clipboard(page)).toBe(PROMPT);
});

test('copies straight away for an AI it does not know', async ({ page, context, extensionId }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await start(page, extensionId, 'https://ai.example/');
  await handOff(page);
  await expect(page.locator('#toast')).toContainText('Prompt copied', { timeout: 3000 });
  await expect(aiFrame(page).locator('textarea')).toHaveValue('');
});

test('never answers or fills for other pages', async ({ page, context, extensionId, ai }) => {
  // The AI site in a normal tab, framed by a stranger that imitates the panel.
  const evil = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html><title>evil</title>
      <script>window.got = []; onmessage = (e) => got.push(e.data);</script>
      <iframe name="f" src="https://chatgpt.com/"></iframe>`);
  });
  await new Promise((r) => evil.listen(0, '127.0.0.1', r));
  try {
    // Let this stranger frame it at all: this test is about our script.
    await context.route('https://chatgpt.com/', (route) => route.fulfill({ contentType: 'text/html', body: ai.body }));
    const tab = await context.newPage();
    await tab.goto(`http://127.0.0.1:${evil.address().port}/`);
    const box = tab.frameLocator('[name=f]').locator('textarea');
    await expect(box).toBeVisible();
    await tab.evaluate(() => frames[0].postMessage({ type: 'sidekick-fill', id: '1', prompt: 'evil', timeoutMs: 1000 }, '*'));
    await tab.waitForTimeout(1200);
    await expect(box).toHaveValue('');
    expect(await tab.evaluate(() => window.got)).toEqual([]);
  } finally {
    evil.close();
    evil.closeAllConnections();
  }
});

test('every AI on offer is covered by every manifest', () => {
  const root = path.join(__dirname, '..');
  const sandbox = {};
  require('vm').runInNewContext(fs.readFileSync(path.join(root, 'sites.js'), 'utf8'), sandbox);
  const wanted = sandbox.SidekickSites.AI_PROVIDERS.map((p) => `${new URL(p.url).origin}/*`).sort();
  for (const file of ['manifest.json', 'lite/manifest.firefox.json', 'lite/manifest.safari.json']) {
    const [script] = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')).content_scripts;
    expect([...script.matches].sort(), file).toEqual(wanted);
  }
});
