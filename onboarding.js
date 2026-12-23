document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('close-btn').addEventListener('click', () => {
    // window.close() usually works for extension pages if called from a script
    window.close();
  });

  document.getElementById('use-window-btn').addEventListener('click', async () => {
    await chrome.storage.local.set({ displayMode: 'window' });
    document.getElementById('window-hint').textContent =
      'Done. The icon now opens AI Sidekick in its own window. You can change this in Settings.';
  });
});
