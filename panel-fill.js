/**
 * Content script on AI chat pages: takes prompts from the panel that frames
 * the page. Does nothing in normal tabs, or when any other page frames it.
 */
(() => {
  const panelOrigin = new URL(chrome.runtime.getURL('')).origin;
  const framedByPanel = window.parent !== window
    && location.ancestorOrigins?.length === 1
    && location.ancestorOrigins[0] === panelOrigin;
  if (!framedByPanel) return;

  const tellPanel = (msg) => window.parent.postMessage(msg, panelOrigin);

  window.addEventListener('message', async (event) => {
    if (event.source !== window.parent || event.origin !== panelOrigin) return;
    if (event.data?.type !== 'sidekick-fill') return;
    const { id, prompt, timeoutMs } = event.data;
    tellPanel({ type: 'sidekick-fill-result', id, ok: await globalThis.SidekickFill.fill(prompt, timeoutMs) });
  });

  tellPanel({ type: 'sidekick-fill-ready' });
})();
