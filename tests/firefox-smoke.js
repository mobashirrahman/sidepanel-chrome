/**
 * Drives the built Firefox edition in a real Firefox. Playwright cannot load
 * Firefox extensions, so this talks to geckodriver directly.
 *
 *   npm run build
 *   FIREFOX_BIN=/path/to/firefox GECKODRIVER_BIN=/path/to/geckodriver npm run test:firefox
 *
 * Runs headless unless HEADED=1.
 */
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const selfSigned = require('./self-signed');

const PORT = 4466;
const DIST = path.join(__dirname, '..', 'dist');
const GECKODRIVER = process.env.GECKODRIVER_BIN || 'geckodriver';
const ADDON_ID = 'ai-sidekick@mobashirrahman';
const UUID = 'b7b0c5a2-6d3e-4c39-9d5e-0f3f0c1d2e3f';
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn) {
  let last;
  for (let i = 0; i < 50; i++) {
    last = await fn();
    if (last) return last;
    await sleep(100);
  }
  throw new Error(`Timed out: ${what} (last value: ${JSON.stringify(last)})`);
}

async function main() {
  const xpi = fs.readdirSync(DIST).find((f) => /^ai-sidekick-firefox-.*\.zip$/.test(f));
  assert(xpi, 'run "npm run build" first');

  // A site that forbids framing, like most of the ones people pin.
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ path: req.url, dest: req.headers['sec-fetch-dest'], cookie: req.headers.cookie });
    res.writeHead(200, {
      'Content-Type': 'text/html',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'Set-Cookie': 'login=yes',
    });
    res.end(`<!doctype html><title>${req.url}</title><p>The quick brown fox on ${req.url}</p>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  // Stands in for https://chatgpt.com, which auto-fill knows. It reports what
  // its message box holds.
  const filled = [];
  let loginWall = false;
  const ai = https.createServer(selfSigned(), (req, res) => {
    if (req.url.startsWith('/filled?')) filled.push(decodeURIComponent(req.url.slice(8)));
    res.writeHead(200, { 'Content-Type': 'text/html' });
    if (loginWall) {
      res.end('<!doctype html><title>AI</title><h1>Please log in</h1>');
      return;
    }
    res.end(`<!doctype html><title>AI</title><div id="box" contenteditable="true" style="min-height:40px"></div>
      <script>box.addEventListener('input', () => setTimeout(() => fetch('/filled?' + encodeURIComponent(box.innerText))));</script>`);
  });
  await new Promise((r) => ai.listen(0, '127.0.0.1', r));

  const driver = spawn(GECKODRIVER, ['--port', String(PORT), '--allow-system-access'], { stdio: 'ignore' });
  let session = '';
  const call = async (method, route, body) => {
    const res = await fetch(`http://127.0.0.1:${PORT}${session}${route}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const { value } = await res.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  const run = (script, ...args) => call('POST', '/execute/sync', { script, args });
  const click = async (selector) => {
    const el = await call('POST', '/element', { using: 'css selector', value: selector });
    await call('POST', `/element/${el[ELEMENT]}/click`, {});
  };
  /** What the sidebar is showing, read from the browser's own UI. */
  const sidebar = async () => {
    await call('POST', '/moz/context', { context: 'chrome' });
    try {
      return await run(`
        const outer = document.getElementById('sidebar');
        const inner = outer?.contentDocument?.getElementById('webext-panels-browser');
        return { open: !!window.SidebarController?.isOpen, url: inner?.currentURI?.spec || '' };`);
    } finally {
      await call('POST', '/moz/context', { context: 'content' });
    }
  };
  const tick = (msg) => console.log(`  ok  ${msg}`);

  try {
    await until('geckodriver to start', () => fetch(`http://127.0.0.1:${PORT}/status`).then((r) => r.ok, () => false));
    const { sessionId } = await call('POST', '/session', {
      capabilities: { alwaysMatch: { acceptInsecureCerts: true, 'moz:firefoxOptions': {
        ...(process.env.FIREFOX_BIN ? { binary: process.env.FIREFOX_BIN } : {}),
        args: process.env.HEADED ? [] : ['-headless'],
        prefs: {
          'extensions.webextensions.uuids': JSON.stringify({ [ADDON_ID]: UUID }),
          'network.proxy.type': 0,
          'network.dns.localDomains': 'chatgpt.com',
          'network.socket.forcePort': `443=${ai.address().port}`,
        },
      } } },
    });
    session = `/session/${sessionId}`;
    await call('POST', '/url', { url: `${base}/tab` });
    assert.equal(await call('POST', '/moz/addon/install', { path: path.join(DIST, xpi), temporary: true }), ADDON_ID);
    await until('sidebar to open on install', async () => (await sidebar()).open);
    tick('installs and opens its sidebar');

    const launcher = `moz-extension://${UUID}/launcher.html`;
    await call('POST', '/url', { url: `${launcher}?view=sidebar` });
    await until('default pins', () => run(`return document.querySelectorAll('#pins li').length === 3`));
    tick('lists the default pins');

    await click('#add-url');
    const input = await call('POST', '/element', { using: 'css selector', value: '#add-url' });
    await call('POST', `/element/${input[ELEMENT]}/value`, { text: `${base}/pinned` });
    await click('#add-form button');
    await until('new pin', () => run(`return document.querySelectorAll('#pins li').length === 4`));
    await click('#pins li:last-child .site');
    await until('pinned site in the sidebar', async () => (await sidebar()).url === `${base}/pinned`);
    const visit = await until('request', () => seen.find((s) => s.path === '/pinned'));
    assert.equal(visit.dest, 'document');
    assert.match(visit.cookie || '', /login=yes/);
    tick('shows a site that forbids framing, with its normal cookies');

    await click('#pins li:last-child .side');
    await until('pin removed', () => run(`return document.querySelectorAll('#pins li').length === 3`));
    tick('unpins');

    await run(`
      const s = document.getElementById('ai-provider');
      s.value = 'custom'; s.dispatchEvent(new Event('change'));
      const c = document.getElementById('custom-ai');
      c.value = arguments[0]; c.dispatchEvent(new Event('change'));`, `${base}/ai`);
    await click('#open-ai');
    await until('AI in the sidebar', async () => (await sidebar()).url === `${base}/ai`);
    tick('opens a custom home AI');

    await run(`chrome.storage.local.set({ aiProvider: 'https://chatgpt.com/' })`);
    const deliver = (prompt) => run(`chrome.windows.getCurrent().then((win) =>
      chrome.runtime.sendMessage({ type: 'deliver', prompt: arguments[0], windowId: win.id }))`, prompt);
    for (const prompt of ['First prompt\n\nwith "lines"', 'Second prompt']) {
      await deliver(prompt);
      const squash = (t) => t.replace(/\s+/g, '');
      await until(`prompt in the sidebar: ${prompt}`, () => filled.some((t) => squash(t) === squash(prompt)));
      assert.equal((await sidebar()).url, 'https://chatgpt.com/');
    }
    tick('fills prompts into the AI in the sidebar, twice in a row');

    loginWall = true;
    await deliver('Third prompt');
    await sleep(8000); // auto-fill keeps looking for a message box this long
    await until('prompt shown for copying', async () => (await sidebar()).url.includes('launcher.html?view=prompt'));
    tick('shows the prompt for copying when it cannot be filled in');

    console.log('Firefox edition: all checks passed');
  } finally {
    if (session) await call('DELETE', '').catch(() => {});
    driver.kill();
    server.close();
    server.closeAllConnections();
    ai.close();
    ai.closeAllConnections();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
