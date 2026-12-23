# Privacy Policy for AI Sidekick

**Last updated:** December 2026

## Overview
AI Sidekick is a browser extension for Chrome, Firefox and Safari designed to enhance your productivity by providing an all-in-one multitasking sidebar. We take your privacy very seriously. This Privacy Policy explains our commitment to keeping your data under your control.

## 1. Information Collection and Use
AI Sidekick **does not** collect, transmit, store externally, or share any personal user data. We do not have any external servers that receive data from your use of the extension.

## 2. Storage
Your data is stored by your browser, on your device. This includes:
- Your pinned websites, their custom URLs, and your workspaces.
- Your preferences (such as your chosen default AI provider, search engine, and app visibility settings).

**Sync:** pinned websites and workspaces are also saved to your browser's own sync storage. If you have browser sync turned on, your browser vendor (for example Google or Mozilla) copies them between your devices under your account. We have no access to that data. Turn off extension sync in your browser to keep it on one device.

If you uninstall the extension, the data stored on that device is deleted by your browser.

**Page text:** when you choose "Summarize page with AI" or "Ask AI about selection", and only then, the extension reads up to 6,000 characters of that page or selection to build a prompt. It keeps the prompt only until it has been copied to your clipboard. It is sent to an AI service only if you paste it there yourself.

**Site icons:** the Firefox and Safari versions load the icon of each site you pinned from that site.

## 3. Required Permissions and Justification
AI Sidekick requires certain permissions to function correctly. The Firefox and Safari versions use only `storage`, `contextMenus`, `scripting` and `activeTab`; the rest apply to Chrome.

- **`storage`**: Used to save your settings and pinned sites, as described above.
- **`contextMenus`**: Adds the right-click entries for pinning, summarizing and asking about a selection.
- **`scripting` and `activeTab`**: Used to read the page text when you ask for a summary or ask about a selection.
- **`clipboardWrite`**: Used to copy the prompt so you can paste it into the AI chat.
- **`favicon`**: Used to show site icons from the browser's own cache.
- **`sidePanel`**: Required to display the extension interface in the Chrome side panel.
- **`tabs`**: Used to identify the URL of your active tab when you click "Pin Current Active Tab". We do not track your browsing history.
- **`<all_urls>`, `declarativeNetRequest`, and `declarativeNetRequestWithHostAccess`**: AI Sidekick allows you to pin and view *any* website of your choosing within the sidebar iframe. Many websites employ security headers (`X-Frame-Options` and `Content-Security-Policy`) that block them from being loaded inside an iframe. These permissions are strictly used to programmatically remove those framing restrictions for the specific sites you pin, enabling them to render correctly in the side panel. The change applies only inside AI Sidekick, never to your normal tabs.

## 4. Third-Party Links and Services
The extension provides shortcuts to third-party services (such as ChatGPT, Google Gemini, Claude, Bing, etc.). These are essentially bookmarks that load the official websites within the side panel. 
Your interactions with these third-party AI providers or search engines are governed by their respective privacy policies and terms of service. AI Sidekick does not intercept, read, or log any queries or responses you exchange with these services.

## 5. Contact
If you have any questions or concerns about this privacy policy, please contact the developer via the support link on the store listing.
