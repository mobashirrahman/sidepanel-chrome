# Web Store Listing Content

Use the following text blocks when uploading your extension to the Chrome Developer Dashboard.

## Short Summary (max 132 chars)
Your ultimate AI chat companion and multitasking hub. Access multiple AIs, pinned sites, and instant search—all from your sidebar!

## Detailed Description
**AI Sidekick** brings the power of multitasking and AI assistance directly to the side of your browser. Stop switching tabs and losing your train of thought—keep everything you need right at your fingertips in a sleek, resizable side panel.

### ✨ Core Features:
- **Your Favorite AI, Instantly:** Choose your default AI provider from a pre-loaded list (ChatGPT, Claude, Gemini, Copilot, DeepSeek, Grok) or add your own custom AI URL. Access it instantly with one click.
- **Pin Any Website:** Want to keep a tutorial, documentation, or your favorite web app open while you browse? Pin any website or your current active tab directly to the sidebar's navigation strip.
- **Split-Screen Multitasking:** True productivity! Use the dynamic drag-and-drop divider to split your sidebar into two vertical panes, allowing you to view your AI assistant and a pinned site simultaneously.
- **Instant Search:** Quickly look up things via Google, Bing, or DuckDuckGo right from the sidebar.
- **Ask About Any Page:** Right-click to summarize a page or ask about a selection. The prompt is filled into your AI chat, ready for you to review and send.
- **Your Own Prompt Library:** Save prompts such as "Fix grammar" or "Translate to English", and run them on any page or selection from the right-click menu.
- **Fully Customizable:** Drag and drop icons to reorder your navigation strip, and toggle the visibility of built-in apps via the Settings menu.

### 🔒 Privacy First
AI Sidekick is completely free, contains zero ads, and respects your privacy. Your settings and pinned sites are stored by your browser, and synced only through your own browser account. We do not collect or sell any of your data. Page text goes only to the AI you chose, and only when you ask.

---

## Developer Dashboard: Permissions Justification
*When submitting, Google will ask you to justify your permissions. Copy and paste this exactly:*

**Storage:** Used to save the user's settings and pinned websites, and to sync pinned websites through the user's own browser account.
**Tabs:** Used to read the URL and title of the active tab when the user pins it or asks for a summary of it, and to focus the extension's own window. We do not track browsing history.
**SidePanel:** Required to mount and display the extension UI inside the browser's side panel.
**ContextMenus:** Adds right-click entries to pin a page, summarize it, ask the AI about a selection, run a saved prompt, and open the sidebar in a separate window.
**Scripting and ActiveTab:** Used to read the text of the current page, or the selection, only when the user chooses "Summarize page with AI", "Ask AI about selection" or a saved prompt.
**ClipboardWrite:** Copies that prompt when it cannot be filled in automatically.
**Content scripts on AI sites:** Fill the prompt into the message box of the user's chosen AI, inside the extension's own panel only. They never submit it and do nothing in normal tabs.
**Data use form:** Declare "Website content". It is passed to the AI service the user chose, at the user's request, and never to us.
**Favicon:** Shows the icons of pinned sites from the browser's local cache, without contacting a third party.
**webRequest:** Used only to learn which tab number the browser gives the extension's own side panel, because Chromium browsers differ. It limits the framing rules to that panel. Requests are never blocked, changed, stored or sent anywhere.

**<all_urls>, declarativeNetRequest, and declarativeNetRequestWithHostAccess:** This extension functions as a secondary browser window within the side panel, allowing users to pin and view ANY custom website of their choosing within an iframe. Many modern websites employ `X-Frame-Options: DENY` or `Content-Security-Policy` headers that block iframe rendering. We strictly use DNR to strip these framing restrictions for the specific URLs the user chooses to pin, enabling them to load correctly in the side panel. For Facebook and Instagram, which refuse framed requests in another way, the rules also mark the panel's request as a normal page load. The rules are limited to the extension's own frames (`initiatorDomains` and `tabIds`), so pages in normal tabs keep all their protections.
