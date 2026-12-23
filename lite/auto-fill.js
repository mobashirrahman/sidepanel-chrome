/**
 * Content script on AI chat pages: fills in a prompt that is waiting for this
 * page. The background only hands one to the sidebar or companion window, so
 * the same site in a normal tab gets nothing.
 */
(async () => {
  const waiting = await chrome.runtime.sendMessage({ type: 'take-prompt' });
  if (!waiting) return;
  const ok = await globalThis.SidekickFill.fill(waiting.prompt, 8000);
  if (!ok) chrome.runtime.sendMessage({ type: 'prompt-not-filled', ...waiting });
})().catch(() => {}); // the extension was reloaded or updated meanwhile
