const { hasSidebar, HOME_PAGE, reveal } = globalThis.SidekickHost;
const { CURATED_SITES, AI_PROVIDERS } = globalThis.SidekickSites;
const Workspaces = globalThis.SidekickWorkspaces;
const Prompts = globalThis.SidekickPrompts;

const $ = (id) => document.getElementById(id);
const view = new URLSearchParams(location.search).get('view');
const isPopup = !view; // the toolbar popup; other views live in the sidebar or companion

let aiProvider = globalThis.SidekickPrompt.DEFAULT_AI;
let pinnedSites = [];
let windowId;

function setStatus(text) {
  $('status').textContent = text;
}

/** http(s) URL for what the user typed, or null. */
function toUrl(text) {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname.includes('.') || url.hostname === 'localhost' ? url.toString() : null;
  } catch {
    return null;
  }
}

async function askBackground(msg) {
  const reply = await chrome.runtime.sendMessage({ ...msg, windowId });
  if (!reply?.ok) setStatus('That site could not be opened.');
  else if (isPopup) window.close();
}

function open(target) {
  reveal(); // first: Firefox needs the click itself
  askBackground({ type: 'navigate', target });
}

// ---------- Lists

function glyph(name, url) {
  const box = document.createElement('span');
  box.className = 'glyph';
  box.textContent = (name || '?').trim().charAt(0).toUpperCase();
  if (url) {
    // Asked from the pinned site itself, so no third party learns about it.
    const img = new Image();
    img.alt = '';
    img.onload = () => box.replaceChildren(img);
    img.src = new URL('/favicon.ico', url).toString();
  }
  return box;
}

function siteRow({ name, icon, onOpen, side }) {
  const li = document.createElement('li');
  const main = document.createElement('button');
  main.className = 'site';
  const label = document.createElement('span');
  label.textContent = name;
  main.append(icon, label);
  main.addEventListener('click', onOpen);
  li.append(main);
  if (side) {
    const btn = document.createElement('button');
    btn.className = 'side';
    btn.textContent = side.text;
    btn.setAttribute('aria-label', side.label);
    btn.addEventListener('click', side.onClick);
    li.append(btn);
  }
  return li;
}

function removePin(url) {
  Workspaces.setActiveSites(pinnedSites.filter((s) => s.url !== url), render);
}

function addPin(url, title) {
  Workspaces.addPin(url, title, (state, added) => {
    setStatus(added ? `Pinned ${title}.` : 'That site is already pinned.');
    render();
  });
}

function render() {
  Workspaces.ensureState((state) => {
    pinnedSites = Workspaces.activeSites(state);

    $('pins').replaceChildren(...pinnedSites.map((site) => siteRow({
      name: site.title,
      icon: glyph(site.title, site.url),
      onOpen: () => open(site.url),
      side: { text: '×', label: `Unpin ${site.title}`, onClick: () => removePin(site.url) },
    })));
    $('no-pins').hidden = pinnedSites.length > 0;

    $('workspace').replaceChildren(...state.workspaces.map((ws) => new Option(ws.name, ws.id)));
    $('workspace').value = state.activeWorkspaceId;
    $('workspace-delete').hidden = state.workspaces.length < 2;

    const pinned = new Set(pinnedSites.map((s) => s.url));
    $('suggestions').replaceChildren(...CURATED_SITES.filter((s) => !pinned.has(s.url)).map((site) => siteRow({
      name: `${site.name} — ${site.desc}`,
      icon: glyph(site.name), // letters only: do not contact sites the user did not pick
      onOpen: () => open(site.url),
      side: { text: '+', label: `Pin ${site.name}`, onClick: () => addPin(site.url, site.name) },
    })));
  });
}

// ---------- Home AI

function aiName() {
  const known = AI_PROVIDERS.find((p) => p.url === aiProvider);
  return known ? known.name : new URL(aiProvider).hostname;
}

function renderAi() {
  const known = AI_PROVIDERS.some((p) => p.url === aiProvider);
  $('ai-provider').value = known ? aiProvider : 'custom';
  $('custom-ai').hidden = known;
  if (!known) $('custom-ai').value = aiProvider;
  $('open-ai').textContent = `Open ${aiName()}`;
  $('prompt-send').textContent = `Copy and open ${aiName()}`;
}

function setAiProvider(url) {
  aiProvider = url;
  chrome.storage.local.set({ aiProvider, aiProviderHasBeenSet: true });
  renderAi();
}

$('ai-provider').replaceChildren(
  ...AI_PROVIDERS.map((p) => new Option(p.name, p.url)),
  new Option('Custom...', 'custom'),
);
$('ai-provider').addEventListener('change', (e) => {
  if (e.target.value !== 'custom') {
    setAiProvider(e.target.value);
    return;
  }
  $('custom-ai').hidden = false;
  $('custom-ai').focus();
});
$('custom-ai').addEventListener('change', (e) => {
  const url = toUrl(e.target.value.trim());
  if (url) setAiProvider(url);
  else setStatus('Please enter a valid address.');
});
$('open-ai').addEventListener('click', () => open(aiProvider));

// ---------- Prompt handoff

/** Shows the prompt for review: the user copies it with a click and pastes it. */
function showPrompt(prompt) {
  $('prompt-card').hidden = false;
  $('prompt-title').textContent = prompt ? 'Your prompt is ready' : 'This page could not be read';
  $('prompt-text').hidden = !prompt;
  $('prompt-send').hidden = !prompt;
  $('prompt-text').value = prompt || '';
  $('open-ai').hidden = !!prompt; // one main button at a time
}

$('prompt-send').addEventListener('click', () => {
  reveal();
  navigator.clipboard.writeText($('prompt-text').value).then(
    () => open(aiProvider),
    () => { $('prompt-text').select(); setStatus('Copying failed. Please copy the text yourself.'); },
  );
});

// ---------- Pins, workspaces, page actions

$('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = toUrl($('add-url').value.trim());
  if (!url) {
    setStatus('Please enter a valid address.');
    return;
  }
  $('add-url').value = '';
  addPin(url, new URL(url).hostname.replace(/^www\./, ''));
});

$('workspace').addEventListener('change', (e) => Workspaces.switchWorkspace(e.target.value, render));
$('workspace-form').addEventListener('submit', (e) => {
  e.preventDefault();
  Workspaces.createWorkspace($('workspace-name').value.trim(), render);
  $('workspace-name').value = '';
});

let deleteArmed = null;
$('workspace-delete').addEventListener('click', () => {
  const id = $('workspace').value;
  if (deleteArmed !== id) {
    deleteArmed = id;
    setStatus('Click Delete again to remove this workspace and its pins.');
    return;
  }
  deleteArmed = null;
  setStatus('');
  Workspaces.deleteWorkspace(id, render);
});

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

$('pin-page').addEventListener('click', async () => {
  const tab = await activeTab();
  if (/^https?:/.test(tab?.url || '')) addPin(tab.url, tab.title || tab.url);
  else setStatus('This page cannot be pinned.');
});
async function runOnActiveTab(template, options) {
  reveal(); // during the click, before anything is awaited
  const tab = await activeTab();
  const prompt = tab ? await Prompts.forTab(tab.id, template, options) : null;
  if (prompt) await askBackground({ type: 'deliver', prompt });
  else showPrompt(null);
}
$('summarize-page').addEventListener('click', () => runOnActiveTab(Prompts.SUMMARIZE, { wholePage: true }));
globalThis.SidekickPromptList.mount($('prompts'), isPopup ? (prompt) => runOnActiveTab(prompt.text) : null);
$('open-home').addEventListener('click', () => open(HOME_PAGE));

// ---------- Start

// Only the popup gets access to the current page (activeTab).
$('page-actions').hidden = !isPopup;
$('open-home').hidden = !(isPopup && hasSidebar);

chrome.windows.getCurrent().then((win) => { if (hasSidebar) windowId = win.id; });
chrome.storage.local.get('aiProvider').then((stored) => {
  if (stored.aiProvider) aiProvider = stored.aiProvider;
  renderAi();
});
if (view === 'prompt') {
  chrome.storage.session.get('aiHandoff').then(({ aiHandoff }) => {
    showPrompt(aiHandoff?.prompt);
    chrome.storage.session.remove('aiHandoff');
  });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.pinnedSites || changes.workspaces) render();
  if (changes.aiProvider?.newValue) {
    aiProvider = changes.aiProvider.newValue;
    renderAi();
  }
});
render();
