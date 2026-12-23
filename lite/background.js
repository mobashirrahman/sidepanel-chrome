// Safari runs this as a service worker, Firefox as an event page that already
// loaded these files through the manifest.
if (typeof importScripts === 'function') {
  importScripts('workspaces.js', 'host.js', 'ai-prompt.js');
}

const DEFAULT_AI = 'https://chatgpt.com/';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'pin-page', title: 'Pin to AI Sidekick', contexts: ['page'] });
    chrome.contextMenus.create({ id: 'ask-selection', title: 'Ask AI about selection', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'summarize-page', title: 'Summarize page with AI', contexts: ['page'] });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab || !/^https?:/.test(info.pageUrl || '')) return;

  if (info.menuItemId === 'pin-page') {
    globalThis.SidekickWorkspaces.addPin(info.pageUrl, tab.title || info.pageUrl);
    return;
  }

  globalThis.SidekickHost.reveal();
  (async () => {
    const mode = info.menuItemId === 'ask-selection' ? 'selection' : 'page';
    const prompt = await globalThis.SidekickPrompt.promptFromTab(tab.id, mode);
    await chrome.storage.session.set({ aiHandoff: { prompt } });
    await globalThis.SidekickHost.navigate(`launcher.html?view=prompt&t=${Date.now()}`, tab.windowId);
  })().catch((error) => console.error(error));
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (!['next-pin', 'prev-pin', 'go-home'].includes(command)) return;
  globalThis.SidekickHost.reveal();

  (async () => {
    const { aiProvider = DEFAULT_AI, pinnedSites = [] } =
      await chrome.storage.local.get(['aiProvider', 'pinnedSites']);
    let target = aiProvider;
    if (command !== 'go-home') {
      const { currentView } = await chrome.storage.session.get('currentView');
      const views = [aiProvider, ...pinnedSites.map((s) => s.url).filter((u) => u !== aiProvider)];
      const at = views.indexOf(currentView);
      const step = command === 'next-pin' ? 1 : -1;
      target = at < 0 ? views[0] : views[(at + step + views.length) % views.length];
    }
    await globalThis.SidekickHost.navigate(target, tab?.windowId);
  })().catch((error) => console.error(error));
});
