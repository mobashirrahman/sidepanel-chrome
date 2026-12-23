/**
 * The prompt library: saved instructions to run on a page or a selection.
 * Shared by every edition, in the background and in pages alike, so it must
 * stay free of window/document references (except inside readPage).
 */
globalThis.SidekickPrompts = (() => {
  const KEY = 'promptLibrary';
  const MENU_PREFIX = 'prompt:';
  const MAX_TEXT = 6000;
  const LIMITS = { prompts: 30, title: 60, text: 4000 };

  /** Used until the first edit; only then is a list written to storage. */
  const EXAMPLES = [
    { id: 'example-translate', title: 'Translate to English', text: 'Translate this into English. Keep the tone and the formatting.' },
    { id: 'example-grammar', title: 'Fix grammar', text: 'Fix the spelling and grammar. Change nothing else, and reply with only the corrected text.' },
    { id: 'example-simple', title: 'Explain simply', text: 'Explain this in plain language, as if to someone new to the topic.' },
    { id: 'example-reply', title: 'Draft a reply', text: 'Draft a short, friendly reply to this message.' },
    { id: 'example-actions', title: 'List action items', text: 'List the action items, with who should do each and by when, if it says so.' },
  ];

  /** The two fixed menu entries, written like any other prompt. */
  const SUMMARIZE = 'Summarize the key points from "{{title}}" ({{url}}):\n\n"""\n{{text}}\n"""';
  const EXPLAIN = 'Explain the following excerpt from "{{title}}" ({{url}}):\n\n"""\n{{text}}\n"""';

  // ---------- Storage

  async function read() {
    const { [KEY]: saved } = await chrome.storage.local.get(KEY);
    return Array.isArray(saved) ? saved : EXAMPLES.map((p) => ({ ...p }));
  }

  /** Adds a prompt, or replaces the one with the same id. */
  async function save({ id, title, text }) {
    const prompt = {
      id: id || `p-${crypto.randomUUID()}`,
      title: title.trim().slice(0, LIMITS.title),
      text: text.trim().slice(0, LIMITS.text),
    };
    if (!prompt.title || !prompt.text) throw new Error('A prompt needs a name and a text.');
    const prompts = await read();
    const at = prompts.findIndex((p) => p.id === prompt.id);
    if (at >= 0) prompts[at] = prompt;
    else if (prompts.length >= LIMITS.prompts) throw new Error(`You can save up to ${LIMITS.prompts} prompts.`);
    else prompts.push(prompt);
    await chrome.storage.local.set({ [KEY]: prompts });
  }

  async function remove(id) {
    await chrome.storage.local.set({ [KEY]: (await read()).filter((p) => p.id !== id) });
  }

  const restoreExamples = () => chrome.storage.local.remove(KEY);

  function onChange(listener) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY]) listener();
    });
  }

  // ---------- Building a prompt

  /** Fills in the placeholders. Without {{text}}, the text goes at the end. */
  function build(template, page) {
    const full = template.includes('{{text}}') ? template : `${template}\n\n"""\n{{text}}\n"""`;
    // One pass, so that placeholders inside the page's own text stay as they are.
    return full.replace(/\{\{(text|title|url)\}\}/g, (_, name) => page[name]);
  }

  // Self-contained: chrome.scripting serializes this into the tab.
  function readPage(maxText) {
    const el = document.activeElement;
    // Firefox leaves text selected inside a form field out of getSelection().
    const inField = el instanceof HTMLTextAreaElement
      ? el.value.slice(el.selectionStart, el.selectionEnd)
      : '';
    const selection = (String(window.getSelection() || '') || inField).trim();
    const body = ((document.body && document.body.innerText) || '').trim();
    return {
      selection: selection.slice(0, maxText),
      body: body.slice(0, maxText),
      title: document.title,
      url: location.href,
    };
  }

  /**
   * Runs a template on a tab: on the selection, or else on the whole page.
   * `menuInfo` is what the browser said about a right-click. It covers text
   * the script cannot reach, such as a selection inside a frame.
   * Resolves to the prompt, or null when there is nothing to read.
   */
  async function forTab(tabId, template, { wholePage = false, menuInfo } = {}) {
    let page = null;
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId }, func: readPage, args: [MAX_TEXT],
      });
      page = result?.result;
    } catch {
      // Browser pages, extension stores and the like.
    }
    const clicked = (menuInfo?.selectionText || '').trim().slice(0, MAX_TEXT);
    // With a right-clicked selection, never fall back to the whole page.
    const text = wholePage
      ? page?.body
      : page?.selection || clicked || (menuInfo?.selectionText ? '' : page?.body);
    if (!text) return null;
    return build(template, {
      text,
      title: page?.title || 'this page',
      url: page?.url || menuInfo?.pageUrl || '',
    });
  }

  // ---------- Right-click menu

  let menuWork = Promise.resolve();

  /** Rebuilds the menu: the edition's own entries, then the saved prompts. */
  function syncMenus(fixedItems) {
    menuWork = menuWork.then(async () => {
      const prompts = await read();
      await new Promise((resolve) => { chrome.contextMenus.removeAll(resolve); });
      const items = [
        ...fixedItems,
        ...(prompts.length ? [{ id: 'prompts-separator', type: 'separator', contexts: ['page', 'selection'] }] : []),
        ...prompts.map((p) => ({
          id: MENU_PREFIX + p.id,
          // Menus read & as a shortcut key and %s as the selected text.
          title: p.title.replace(/&/g, '&&').replace(/%s/g, '% s'),
          contexts: ['page', 'selection'],
        })),
      ];
      for (const item of items) {
        chrome.contextMenus.create(item, () => {
          if (chrome.runtime.lastError) console.error('Menu entry skipped:', chrome.runtime.lastError.message);
        });
      }
    }).catch((error) => console.error(error));
    return menuWork;
  }

  /** The template and options behind a clicked menu entry, or null. */
  async function fromMenu(info) {
    if (info.menuItemId === 'summarize-page') return { template: SUMMARIZE, wholePage: true, menuInfo: info };
    if (info.menuItemId === 'ask-ai-selection') return { template: EXPLAIN, menuInfo: info };
    const prompt = (await read()).find((p) => MENU_PREFIX + p.id === info.menuItemId);
    return prompt ? { template: prompt.text, menuInfo: info } : null;
  }

  const isPromptMenu = (id) => id === 'summarize-page' || id === 'ask-ai-selection' || String(id).startsWith(MENU_PREFIX);

  /** Resolves to the prompt for a clicked menu entry, or null. */
  async function forMenuClick(info, tabId) {
    const job = await fromMenu(info);
    return job && forTab(tabId, job.template, job);
  }

  return {
    LIMITS, SUMMARIZE, read, save, remove, restoreExamples, onChange,
    build, forTab, syncMenus, isPromptMenu, forMenuClick,
  };
})();
