/** Gets a finished prompt to the user's home AI. */

const DEFAULT_AI = 'https://chatgpt.com/';

/** A prompt nobody picked up (say, the AI wanted a login) is not kept around. */
const PROMPT_LIFETIME_MS = 2 * 60 * 1000;

/** auto-fill.js runs on this site: listed in the manifest, and allowed by the user. */
async function canFill(aiProvider) {
  if (!globalThis.SidekickSites.AI_PROVIDERS.some((p) => p.url === aiProvider)) return false;
  return chrome.permissions.contains({ origins: [`${new URL(aiProvider).origin}/*`] });
}

/** Shows the prompt on our own page, with a button that copies it. */
async function showForCopying(prompt, windowId) {
  await chrome.storage.session.set({ aiHandoff: { prompt } });
  await globalThis.SidekickHost.navigate(`launcher.html?view=prompt&t=${Date.now()}`, windowId);
}

/** Opens the home AI with the prompt filled in, or shows it when that cannot work. */
async function deliver(prompt, windowId) {
  const { aiProvider = DEFAULT_AI } = await chrome.storage.local.get('aiProvider');
  if (!prompt || !await canFill(aiProvider)) {
    await showForCopying(prompt, windowId);
    return;
  }
  await chrome.storage.session.set({
    waitingPrompt: { prompt, windowId, host: new URL(aiProvider).hostname, ts: Date.now() },
  });
  await globalThis.SidekickHost.navigate(aiProvider, windowId);
}

/** Hands the waiting prompt to the AI page it is meant for, once. */
async function take(sender) {
  if (!await globalThis.SidekickHost.isOurs(sender)) return null;
  const { waitingPrompt } = await chrome.storage.session.get('waitingPrompt');
  if (!waitingPrompt || new URL(sender.url).hostname !== waitingPrompt.host) return null;
  await chrome.storage.session.remove('waitingPrompt');
  const { prompt, windowId, ts } = waitingPrompt;
  return Date.now() - ts < PROMPT_LIFETIME_MS ? { prompt, windowId } : null;
}

globalThis.SidekickPrompt = { DEFAULT_AI, deliver, take, showForCopying };
