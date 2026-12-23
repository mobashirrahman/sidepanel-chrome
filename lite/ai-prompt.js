/** Turns the page (or the selection) of a tab into a prompt for the home AI. */

// Self-contained: chrome.scripting serializes this into the tab.
function extractForAi(mode) {
  const selection = String(window.getSelection() || '').trim();
  const text = mode === 'selection' && selection
    ? selection
    : ((document.body && document.body.innerText) || '').trim();
  return { text: text.slice(0, 6000), title: document.title, url: location.href };
}

/** Resolves to the prompt, or null when the page cannot be read. */
async function promptFromTab(tabId, mode) {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractForAi,
      args: [mode],
    });
    const data = result?.result;
    if (!data?.text) return null;
    const head = mode === 'selection' ? 'Explain the following excerpt' : 'Summarize the key points';
    return `${head} from "${data.title || 'this page'}" (${data.url}):\n\n"""\n${data.text}\n"""`;
  } catch {
    return null; // browser pages, add-on stores and the like
  }
}

globalThis.SidekickPrompt = { promptFromTab };
