const http = require('http');
const { test, expect, openPanel, seedStorage } = require('./fixtures');

/**
 * Other Chromium browsers can give their side panel a tab id that the
 * extension APIs do not explain. Hiding the panel's own context has the same
 * effect here: its frames get an id that nothing announced.
 */
let server;
let site;
test.beforeEach(async ({ page }) => {
  server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" });
    res.end(`<!doctype html><title>x</title><h1>Page ${req.url}</h1><a href="/next">next</a>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  site = `http://127.0.0.1:${server.address().port}/`;
  await page.addInitScript(() => {
    if (globalThis.chrome?.runtime?.getContexts) chrome.runtime.getContexts = async () => [];
  });
});
test.afterEach(() => { server.close(); server.closeAllConnections(); });

test('sites load in a panel whose tab id is unknown, also after a click inside', async ({ page, context, extensionId }) => {
  await seedStorage(page, extensionId, { aiProvider: site, pinnedSites: [] });
  await openPanel(page, extensionId);
  const frame = page.frameLocator('#ai-frame');
  await expect(frame.locator('h1')).toHaveText('Page /');
  await frame.locator('a').click();
  await expect(frame.locator('h1')).toHaveText('Page /next');

  // A normal page still cannot frame the same site.
  const other = await context.newPage();
  await other.goto(site.replace('127.0.0.1', 'localhost'));
  await other.evaluate((src) => { document.body.innerHTML = `<iframe src="${src}"></iframe>`; }, site);
  await expect(other.frameLocator('iframe').locator('body')).toContainText('refused to connect');
});

test('a page tab whose id the panel borrows keeps its protection', async ({ page, context, extensionId }) => {
  await seedStorage(page, extensionId, { aiProvider: site, pinnedSites: [] });
  const other = await context.newPage();
  await other.goto(site.replace('127.0.0.1', 'localhost'));
  const tabIds = await page.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://localhost/*' });
    await chrome.storage.session.set({ seenPanelTabIds: [tab.id, 987654] });
    await globalThis.SidekickFrameRules.refresh();
    const rules = await chrome.declarativeNetRequest.getSessionRules();
    return { borrowed: tab.id, ids: rules.find((r) => r.id === 1).condition.tabIds };
  });
  expect(tabIds.ids).toContain(987654);
  expect(tabIds.ids).not.toContain(tabIds.borrowed);
});
