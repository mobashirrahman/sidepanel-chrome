// Safari runs this as a service worker, Firefox as an event page that already
// loaded these files through the manifest.
if (typeof importScripts === 'function') {
  importScripts('workspaces.js', 'sites.js', 'host.js', 'ai-prompt.js');
}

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
    await globalThis.SidekickPrompt.deliver(prompt, tab.windowId);
  })().catch((error) => console.error(error));
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (!['next-pin', 'prev-pin', 'go-home'].includes(command)) return;
  globalThis.SidekickHost.reveal();

  (async () => {
    const { aiProvider = globalThis.SidekickPrompt.DEFAULT_AI, pinnedSites = [] } =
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

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'take-prompt') {
    globalThis.SidekickPrompt.take(sender).then(sendResponse, () => sendResponse(null));
    return true; // answered later
  }
  if (msg?.type === 'prompt-not-filled') {
    globalThis.SidekickPrompt.showForCopying(msg.prompt, msg.windowId).catch((error) => console.error(error));
    return;
  }

  // The rest is for our own pages, not for content scripts.
  if (!(sender.url || '').startsWith(chrome.runtime.getURL(''))) return;
  const reply = (work) => {
    work.then(() => sendResponse({ ok: true }), (error) => {
      console.error(error);
      sendResponse({ ok: false });
    });
    return true;
  };
  if (msg?.type === 'navigate') return reply(globalThis.SidekickHost.navigate(msg.target, msg.windowId));
  if (msg?.type === 'deliver') return reply(globalThis.SidekickPrompt.deliver(msg.prompt, msg.windowId));
});
