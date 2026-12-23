/**
 * The list and editor for saved prompts, shared by the panel and the launcher.
 * mount(container, onRun) keeps itself up to date. Without onRun the prompts
 * can be edited but not run.
 */
globalThis.SidekickPromptList = (() => {
  const Prompts = globalThis.SidekickPrompts;

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function mount(container, onRun) {
    async function showList() {
      const prompts = await Prompts.read();
      const rows = prompts.map((prompt) => {
        const edit = el('button', { type: 'button', className: 'prompt-edit', textContent: 'Edit' });
        edit.setAttribute('aria-label', `Edit ${prompt.title}`);
        edit.addEventListener('click', () => showEditor(prompt));
        const name = onRun
          ? el('button', { type: 'button', className: 'prompt-run', textContent: prompt.title, title: prompt.text })
          : el('span', { className: 'prompt-run', textContent: prompt.title, title: prompt.text });
        if (onRun) name.addEventListener('click', () => onRun(prompt));
        return el('li', {}, name, edit);
      });

      const add = el('button', { type: 'button', className: 'secondary-btn prompt-new', textContent: 'New prompt' });
      add.addEventListener('click', () => showEditor({ title: '', text: '' }));
      const actions = el('div', { className: 'modal-actions' }, add);
      if (!prompts.length) {
        const examples = el('button', { type: 'button', className: 'secondary-btn', textContent: 'Add the examples back' });
        examples.addEventListener('click', () => Prompts.restoreExamples());
        actions.prepend(examples);
      }

      container.replaceChildren(
        el('p', {
          className: 'subtext',
          textContent: onRun
            ? 'Runs on the text you selected, or on the whole page. Also in the right-click menu.'
            : 'Run these from the right-click menu or the toolbar button.',
        }),
        el('ul', { className: 'prompt-list' }, ...rows),
        actions,
      );
    }

    function showEditor(prompt) {
      const title = el('input', {
        className: 'text-input prompt-title', value: prompt.title, maxLength: Prompts.LIMITS.title, placeholder: 'Name', required: true,
      });
      title.setAttribute('aria-label', 'Prompt name');
      const text = el('textarea', {
        className: 'text-input prompt-text', value: prompt.text, maxLength: Prompts.LIMITS.text, rows: 6,
        placeholder: 'For example: Translate this into French.', required: true,
      });
      text.setAttribute('aria-label', 'Prompt text');
      const problem = el('p', { className: 'subtext' });
      problem.setAttribute('role', 'alert');

      const cancel = el('button', { type: 'button', className: 'secondary-btn', textContent: 'Cancel' });
      cancel.addEventListener('click', showList);
      const actions = el('div', { className: 'modal-actions' }, cancel, el('button', { className: 'primary-btn prompt-save', textContent: 'Save' }));
      if (prompt.id) {
        const del = el('button', { type: 'button', className: 'secondary-btn prompt-delete', textContent: 'Delete' });
        del.addEventListener('click', () => Prompts.remove(prompt.id).then(showList));
        actions.prepend(del);
      }

      const form = el('form', { className: 'prompt-form' }, title, text,
        el('p', { className: 'subtext', textContent: 'The page text is added at the end. To place it yourself, write {{text}}. {{title}} and {{url}} work too.' }),
        problem, actions);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        Prompts.save({ id: prompt.id, title: title.value, text: text.value })
          .then(showList, (error) => { problem.textContent = error.message; });
      });
      container.replaceChildren(form);
      title.focus();
    }

    // Do not pull an open editor away when another window saves something.
    Prompts.onChange(() => { if (!container.querySelector('form')) showList(); });
    return showList();
  }

  return { mount };
})();
