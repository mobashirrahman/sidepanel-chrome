# Privacy Policy for AI Sidekick

**Last updated:** December 2026

## Overview
AI Sidekick is a browser extension for Chrome, Firefox and Safari designed to enhance your productivity by providing an all-in-one multitasking sidebar. We take your privacy very seriously. This Privacy Policy explains our commitment to keeping your data under your control.

## 1. Information Collection and Use
We **do not** collect, receive, or sell any personal user data. The only page content that leaves your browser is what you ask to have summarized or explained, and it goes to the AI service you chose, as described in section 2. We do not have any external servers that receive data from your use of the extension.

## 2. Storage
Your data is stored by your browser, on your device. This includes:
- Your pinned websites, their custom URLs, and your workspaces.
- Your saved prompts, which stay on this device.
- Your preferences (such as your chosen default AI provider, search engine, and app visibility settings).

**Sync:** pinned websites and workspaces are also saved to your browser's own sync storage. If you have browser sync turned on, your browser vendor (for example Google or Mozilla) copies them between your devices under your account. We have no access to that data. Turn off extension sync in your browser to keep it on one device.

If you uninstall the extension, the data stored on that device is deleted by your browser.

**Page text:** when you choose "Summarize page with AI", "Ask AI about selection" or one of your saved prompts, and only then, the extension reads up to 6,000 characters of that page or selection to build a prompt. It then places that prompt in the message box of the AI service you chose as your home AI, which makes the text available to that service. The extension never presses send: you review the prompt and send it yourself. If the message box cannot be found, the prompt is copied to your clipboard or shown for you to copy instead. The prompt is not kept after that.

**Site icons:** the Firefox and Safari versions load the icon of each site you pinned from that site.

## 3. Required Permissions and Justification
AI Sidekick requires certain permissions to function correctly. The Firefox and Safari versions use only `storage`, `contextMenus`, `scripting` and `activeTab`; the rest apply to Chrome.

- **`storage`**: Used to save your settings and pinned sites, as described above.
- **`contextMenus`**: Adds the right-click entries for pinning, summarizing and asking about a selection.
- **`scripting` and `activeTab`**: Used to read the page text when you ask for a summary, ask about a selection, or run a saved prompt.
- **Access to the listed AI sites**: Used to place the prompt in their message box. The extension does not read your conversations.
- **`clipboardWrite`**: Used to copy the prompt when it cannot be placed in the message box.
- **`favicon`**: Used to show site icons from the browser's own cache.
- **`sidePanel`**: Required to display the extension interface in the Chrome side panel.
- **`tabs`**: Used to identify the URL of your active tab when you click "Pin Current Active Tab". We do not track your browsing history.
- **`webRequest`**: Used only to recognise the extension's own side panel, so that the framing changes below apply there and nowhere else. No requests are recorded, changed or shared.
- **`<all_urls>`, `declarativeNetRequest`, and `declarativeNetRequestWithHostAccess`**: AI Sidekick allows you to pin and view *any* website of your choosing within the sidebar iframe. Many websites employ security headers (`X-Frame-Options` and `Content-Security-Policy`) that block them from being loaded inside an iframe. These permissions are strictly used to programmatically remove those framing restrictions for the specific sites you pin, enabling them to render correctly in the side panel. Facebook and Instagram also refuse requests that say they come from a frame, so the panel requests them as normal pages. The change applies only inside AI Sidekick, never to your normal tabs.

## 4. Third-Party Links and Services
The extension provides shortcuts to third-party services (such as ChatGPT, Google Gemini, Claude, Bing, etc.). These are essentially bookmarks that load the official websites within the side panel. 
Your interactions with these third-party AI providers or search engines are governed by their respective privacy policies and terms of service. Apart from placing a prompt you asked for, AI Sidekick does not intercept, read, or log any queries or responses you exchange with these services.

## 5. Contact
If you have any questions or concerns about this privacy policy, please contact the developer via the support link on the store listing.
