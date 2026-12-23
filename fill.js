/**
 * Puts a prompt into the message box of an AI chat page, without sending it.
 * Content script, shared by every edition.
 *
 * There are no per-site selectors: chat pages rename those often, while "the
 * largest editable box you can see" has stayed true for all of them.
 */
globalThis.SidekickFill = (() => {
  const POLL_MS = 250;

  function isUsable(el) {
    if (el.disabled || el.readOnly || el.getAttribute('aria-hidden') === 'true') return false;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 80 && box.height > 10 && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  function findComposer() {
    const area = (el) => {
      const box = el.getBoundingClientRect();
      return box.width * box.height;
    };
    return [...document.querySelectorAll('textarea, [contenteditable]:not([contenteditable="false"])')]
      .filter((el) => isUsable(el) && !el.parentElement?.closest('[contenteditable]:not([contenteditable="false"])'))
      .sort((a, b) => area(b) - area(a))[0] || null;
  }

  const squash = (text) => text.replace(/\s+/g, '');
  const textOf = (el) => (el instanceof HTMLTextAreaElement ? el.value : el.innerText || '');

  /** Compared without whitespace: editors turn line breaks into paragraphs. */
  const contains = (el, prompt) => squash(textOf(el)).includes(squash(prompt));

  const settle = () => new Promise((r) => setTimeout(r, 100));

  async function fillTextarea(el, prompt) {
    const draft = el.value.trim();
    // Content scripts see the browser's own setter, not the one React patches
    // onto the element, so React notices the change through the input event.
    el.value = draft ? `${draft}\n\n${prompt}` : prompt;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
    await settle();
    return contains(el, prompt);
  }

  function caretToEnd(el) {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function fillEditor(el, prompt) {
    const before = squash(textOf(el));
    caretToEnd(el);
    await settle(); // editors pick up the caret from selectionchange

    const type = () => document.execCommand('insertText', false, prompt);
    const paste = () => {
      const data = new DataTransfer();
      data.setData('text/plain', prompt);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    };
    // Typing comes first: chat pages may turn a long paste into an attachment,
    // which would look like nothing had arrived. Lexical editors are the
    // exception, because they drop the line breaks of typed text.
    const ways = el.dataset.lexicalEditor ? [paste, type] : [type, paste];
    for (const insert of ways) {
      insert();
      await settle();
      if (contains(el, prompt)) return true;
      // Trying again on top of half-accepted text would duplicate it.
      if (squash(textOf(el)) !== before) return false;
    }
    return false;
  }

  /**
   * Waits for the message box, then adds the prompt after any draft in it.
   * Resolves to whether the prompt is really there.
   */
  async function fill(prompt, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let previous = null;
    for (;;) {
      const el = findComposer();
      // Same box twice in a row: pages swap a placeholder box while loading.
      if (el && el === previous) {
        el.focus();
        return el instanceof HTMLTextAreaElement ? fillTextarea(el, prompt) : fillEditor(el, prompt);
      }
      previous = el;
      if (Date.now() > deadline) return false;
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }

  return { fill };
})();
