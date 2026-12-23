const http = require('http');
const { test, expect, openPanel, seedStorage } = require('./fixtures');

/** Local site that refuses framing, records what each request looked like. */
async function startSite() {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({
      path: req.url,
      ua: req.headers['user-agent'] || '',
      mobileHint: req.headers['sec-ch-ua-mobile'],
      dest: req.headers['sec-fetch-dest'],
    });
    res.writeHead(200, {
      'Content-Type': 'text/html',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
    });
    res.end(`<!doctype html><title>${req.url}</title><body>page ${req.url}</body>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    seen,
    base: `http://127.0.0.1:${server.address().port}`,
    frames: (path) => seen.filter((s) => s.dest === 'iframe' && s.path === path),
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

const frameText = (page, path) => async () => {
  const frame = page.frames().find((f) => f.url().endsWith(path));
  return frame ? frame.evaluate(() => document.body.innerText).catch(() => '') : '';
};

test('a pinned site stays unframeable for ordinary web pages', async ({ page, context, extensionId }) => {
  const site = await startSite();
  const evil = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html><title>evil</title><iframe src="${site.base}/victim"></iframe>`);
  });
  await new Promise((r) => evil.listen(0, '127.0.0.1', r));
  try {
    await seedStorage(page, extensionId, { aiProvider: `${site.base}/home`, pinnedSites: [{ url: `${site.base}/pin`, title: 'Pin' }] });
    await openPanel(page, extensionId);

    // The panel itself can frame it...
    await page.locator('#pinned-sites-container .app-icon').first().click();
    await expect.poll(frameText(page, '/pin')).toContain('page /pin');

    // ...a random site in a normal tab must not (clickjacking).
    const tab = await context.newPage();
    await tab.goto(`http://localhost:${evil.address().port}/`);
    await expect.poll(() => site.frames('/victim').length).toBe(1);
    await tab.waitForTimeout(300);
    expect(await frameText(tab, '/victim')()).not.toContain('page /victim');
    const victim = site.frames('/victim')[0];
    expect(victim.ua).not.toContain('Android');
  } finally {
    evil.close();
    evil.closeAllConnections();
    site.close();
  }
});

test('desktop view switches the user agent on and back off', async ({ page, extensionId }) => {
  const site = await startSite();
  try {
    await seedStorage(page, extensionId, { aiProvider: `${site.base}/home`, pinnedSites: [{ url: `${site.base}/pin`, title: 'Pin' }] });
    await openPanel(page, extensionId);
    await page.locator('#pinned-sites-container .app-icon').first().click();
    await expect.poll(() => site.frames('/pin').length).toBe(1);
    expect(site.frames('/pin')[0].ua).toContain('Android');

    for (const [i, desktop] of [[2, true], [3, false], [4, true]]) {
      await page.locator('#bar-menu-trigger').click();
      await page.locator('#menu-desktop').click();
      await expect.poll(() => site.frames('/pin').length).toBe(i);
      const last = site.frames('/pin').at(-1);
      expect(last.ua.includes('Android'), `toggle ${i - 1} user agent`).toBe(!desktop);
      expect(last.mobileHint, `toggle ${i - 1} client hint`).toBe(desktop ? '?0' : '?1');
    }
  } finally {
    site.close();
  }
});

test('changing the AI provider loads and shows it straight away', async ({ page, extensionId }) => {
  const site = await startSite();
  try {
    await seedStorage(page, extensionId, { aiProvider: `${site.base}/home`, pinnedSites: [{ url: `${site.base}/pin`, title: 'Pin' }] });
    await openPanel(page, extensionId);
    await page.locator('#pinned-sites-container .app-icon').first().click();
    await expect.poll(frameText(page, '/pin')).toContain('page /pin');

    // A host nothing has pinned: its framing rule has to exist before the load.
    const provider = site.base.replace('127.0.0.1', 'localhost') + '/ai';
    await page.locator('#settings-btn').click();
    await page.locator('#ai-provider').selectOption('custom');
    await page.locator('#custom-ai-url').fill(provider);
    await page.locator('#custom-ai-url').press('Enter');
    await page.locator('#close-settings').click();

    await expect.poll(frameText(page, '/ai')).toContain('page /ai');
    const z = await page.evaluate(() => ({
      ai: +document.getElementById('ai-frame').style.zIndex,
      pins: [...document.querySelectorAll('.iframe-container iframe:not([id])')].map((f) => +f.style.zIndex),
    }));
    expect(z.ai).toBeGreaterThan(Math.max(...z.pins));
  } finally {
    site.close();
  }
});

test('the search engine picked at first use shows up in Settings', async ({ page, extensionId }) => {
  await seedStorage(page, extensionId, { aiProvider: 'http://127.0.0.1:9/' });
  await openPanel(page, extensionId);
  // The rail binds its clicks when the pins render.
  await expect(page.locator('#pinned-sites-container .app-icon')).toHaveCount(3);
  await page.locator('#search-icon').click();
  await page.locator('#welcome-search-provider').selectOption({ label: 'DuckDuckGo' });
  await page.locator('#search-save-btn').click();
  await openPanel(page, extensionId);
  await expect(page.locator('#search-provider option:checked')).toHaveText('DuckDuckGo');
});

test('settings offers no switches that do nothing', async ({ page, extensionId }) => {
  await openPanel(page, extensionId);
  await expect(page.locator('#touch-toggle')).toHaveCount(0);
  await expect(page.locator('[name="appearanceMode"]')).toHaveCount(0);
});

test('window mode opens the sidekick as its own window with working frames', async ({ page, context, serviceWorker, extensionId }) => {
  const site = await startSite();
  try {
    await seedStorage(page, extensionId, {
      displayMode: 'window',
      aiProvider: `${site.base}/home`,
      pinnedSites: [{ url: `${site.base}/pin`, title: 'Pin' }],
    });
    // Browsers without a working side panel (Arc) use this path.
    await expect.poll(() => serviceWorker.evaluate(() =>
      chrome.sidePanel.getPanelBehavior().then((b) => b.openPanelOnActionClick))).toBe(false);
    await page.goto('about:blank'); // this tab is showing the panel too
    const [win] = await Promise.all([
      context.waitForEvent('page'),
      serviceWorker.evaluate(() => globalThis.SidekickBackground.openSidekick()),
    ]);
    await win.locator('#pinned-sites-container .app-icon').first().click();
    await expect.poll(frameText(win, '/pin')).toContain('page /pin');

    // A second open focuses the same window instead of stacking another.
    const before = context.pages().length;
    await serviceWorker.evaluate(() => globalThis.SidekickBackground.openSidekick());
    await win.waitForTimeout(400);
    expect(context.pages().length).toBe(before);
  } finally {
    site.close();
  }
});
