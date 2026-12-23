/**
 * Where a site is shown, for browsers without Chrome's side panel.
 *
 * Firefox: the sidebar shows the site itself, as a top-level page. Nothing is
 * framed, so no security header has to be touched (Mozilla's add-on policies
 * forbid that) and the site sees its normal cookies.
 * Safari has no sidebar for extensions, so sites open in one reused companion
 * window instead.
 *
 * Loaded by the background script and the launcher page alike, but the launcher
 * leaves navigate() to the background: as a popup it can close at any moment.
 */
const HOME_PAGE = 'launcher.html?view=sidebar';
const COMPANION_SIZE = { width: 440, height: 860 };

const sidebar = globalThis.browser?.sidebarAction;

/** Firefox only opens the sidebar during a user gesture: call before any await. */
function reveal() {
  if (sidebar) sidebar.open().catch((error) => console.error(error));
}

async function showInCompanion(url) {
  const { companion } = await chrome.storage.session.get('companion');
  if (companion) {
    try {
      await chrome.tabs.update(companion.tabId, { url });
      await chrome.windows.update(companion.windowId, { focused: true });
      return;
    } catch {
      // The user closed it: open a new one below.
    }
  }
  // Recorded before the page loads, which may ask for its prompt (see isOurs).
  const win = await chrome.windows.create({ url: 'about:blank', type: 'popup', ...COMPANION_SIZE });
  const [tab] = win.tabs || await chrome.tabs.query({ windowId: win.id });
  await chrome.storage.session.set({ companion: { windowId: win.id, tabId: tab.id } });
  await chrome.tabs.update(tab.id, { url });
}

/**
 * Shows a web page, or one of our own pages given by file name. Always pass the
 * window: in Firefox a panel once set for a window hides the general one.
 */
async function navigate(target, windowId) {
  const url = /^https?:/.test(target) ? target : chrome.runtime.getURL(target);
  await chrome.storage.session.set({ currentView: target });
  if (sidebar) {
    const where = windowId === undefined ? {} : { windowId };
    // Firefox ignores an address it was already given, even when the user has
    // browsed on from there, so go through a blank page.
    if (await sidebar.getPanel(where) === url) await sidebar.setPanel({ panel: 'about:blank', ...where });
    await sidebar.setPanel({ panel: url, ...where });
  } else {
    await showInCompanion(url);
  }
}

/** Whether a content script's message comes from the sidebar or companion. */
async function isOurs(sender) {
  if (sidebar) return !sender.tab;
  const { companion } = await chrome.storage.session.get('companion');
  return !!sender.tab && sender.tab.id === companion?.tabId;
}

globalThis.SidekickHost = { HOME_PAGE, hasSidebar: !!sidebar, reveal, navigate, isOurs };
