/**
 * Framing-header rules, scoped to what the user actually pinned.
 *
 * These used to live in a static ruleset with no urlFilter, which meant Chrome
 * rewrote response headers and spoofed the User-Agent on every subframe of
 * every page in every tab — not just the frames this panel creates.
 *
 * Matching on the pinned domains alone is not enough either: it would strip the
 * clickjacking protection of every pinned site for any page in any tab that
 * frames it. So every rule comes twice, once for each way to know our frames:
 *  - by initiator: the panel itself pointed the frame at the site. This holds
 *    in every browser, but not once a framed site navigates by itself.
 *  - by tab: anything in the panel's tab. That is -1 for Chrome's side panel,
 *    but other Chromium browsers may number theirs differently.
 * Matching on tabs needs session rules. Those are gone after a browser restart,
 * and the panel reinstalls them before it loads any frame.
 */

const RULE_IDS = {
  stripFramingHeaders: 1,
  spoofMobileUserAgent: 2,
  spoofInstagramAssets: 3,
  loadAsPage: 4,
};

/** Added to a rule's id for its by-initiator copy. */
const BY_INITIATOR = 10;

const ALL_RULE_IDS = Object.values(RULE_IDS).flatMap((id) => [id, id + BY_INITIATOR]);

const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36 EdgA/116.0.0.0';

const IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const FRAMING_HEADERS = [
  { header: 'x-frame-options', operation: 'remove' },
  { header: 'content-security-policy', operation: 'remove' },
  { header: 'content-security-policy-report-only', operation: 'remove' },
  // x.com serves `cross-origin-resource-policy: same-origin` on top of
  // X-Frame-Options + frame-ancestors, so stripping only the framing headers
  // still leaves Chrome's "refused to connect" page. COEP/COOP can block
  // framing the same way on other sites, so strip the whole cross-origin
  // isolation family for the panel's sub_frames.
  { header: 'cross-origin-resource-policy', operation: 'remove' },
  { header: 'cross-origin-embedder-policy', operation: 'remove' },
  { header: 'cross-origin-opener-policy', operation: 'remove' },
];

/**
 * Media hosts that must keep the desktop User-Agent. With the mobile UA,
 * www.youtube.com answers 302 to m.youtube.com, whose player is built for
 * foreground-only playback and pauses as soon as the frame is backgrounded.
 * The desktop player keeps audio going, so these domains get framing-header
 * stripping but never the Android spoof. Kept in registrable-domain form to
 * match what hostnames() produces.
 */
const DESKTOP_UA_HOSTS = [
  'youtube.com',
  'youtu.be',
  'spotify.com',
  'soundcloud.com',
  'twitch.tv',
  'netflix.com',
];

function isDesktopUaHost(domain) {
  return DESKTOP_UA_HOSTS.some((h) => domain === h || domain.endsWith('.' + h));
}

/**
 * Reduces a hostname to its registrable domain, because pinned sites routinely
 * redirect across their own subdomains and DNR only matches what
 * requestDomains lists: www.twitch.tv -> m.twitch.tv,
 * maps.google.com -> consent.google.com, mail.yahoo.com -> login.yahoo.com.
 * DNR matches subdomains of listed domains, so the registrable domain covers
 * the whole login/consent/mobile-redirect chain while staying scoped to what
 * the user pinned. The public suffix list (psl.js) says where that boundary
 * is: taking the last two labels would turn www.example.co.uk into all of
 * co.uk, and someone.github.io into everyone's github.io. Anything without a
 * registrable domain (IPs, single-label hosts) passes through untouched.
 */
function registrableDomain(hostname) {
  if (!hostname || /^[\d.]+$/.test(hostname) || hostname.includes(':')) return hostname;
  return globalThis.psl.get(hostname) || hostname;
}

/** Unique registrable domains from pinned sites plus the AI provider and search engine. */
function hostnames(pinnedSites, extraUrls) {
  const hosts = new Set();
  const add = (url) => {
    try {
      const { hostname } = new URL(url);
      const domain = registrableDomain(hostname);
      if (domain) hosts.add(domain);
    } catch {}
  };
  for (const site of pinnedSites || []) add(site.url);
  for (const url of extraUrls || []) add(url);
  return [...hosts].sort();
}

function stripFramingHeadersRule(requestDomains) {
  return {
    id: RULE_IDS.stripFramingHeaders,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      responseHeaders: FRAMING_HEADERS,
    },
    condition: {
      requestDomains,
      resourceTypes: ['sub_frame'],
    },
  };
}

function spoofMobileUserAgentRule(requestDomains, desktopHosts) {
  return {
    id: RULE_IDS.spoofMobileUserAgent,
    priority: 2,
    action: {
      type: 'modifyHeaders',
      // The UA says Android, so the client hints must agree. Chrome keeps
      // sending the host's real (desktop) hints otherwise, and that
      // UA/hints mismatch is a classic bot signal: Cloudflare-fronted sites
      // such as chatgpt.com answer with harder challenges that can stall
      // inside a sandboxed frame. (Instagram already does the same dance
      // for iOS in spoofInstagramAssetsRule.)
      requestHeaders: [
        { header: 'User-Agent', operation: 'set', value: ANDROID_UA },
        { header: 'Sec-Ch-Ua', operation: 'set', value: '"Chromium";v="116", "Not)A;Brand";v="24", "Google Chrome";v="116"' },
        { header: 'Sec-Ch-Ua-Mobile', operation: 'set', value: '?1' },
        { header: 'Sec-Ch-Ua-Platform', operation: 'set', value: '"Android"' },
      ],
    },
    condition: {
      requestDomains,
      // "Show desktop view": leaving these out sends the browser's own user
      // agent and client hints, which always agree with each other.
      ...(desktopHosts.length ? { excludedRequestDomains: desktopHosts } : {}),
      resourceTypes: ['sub_frame'],
    },
  };
}

/**
 * Instagram needs its own subresources spoofed as iOS too, not just the frame
 * itself. main_frame is deliberately excluded: previously this rule rewrote the
 * User-Agent of Instagram opened in a real tab, which is not what anyone wants.
 */
function spoofInstagramAssetsRule(requestDomains, desktopHosts) {
  const domains = requestDomains.filter(
    (d) => d === 'instagram.com' || d.endsWith('.instagram.com')
  );
  if (!domains.length) return null;

  return {
    id: RULE_IDS.spoofInstagramAssets,
    priority: 3,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        { header: 'User-Agent', operation: 'set', value: IOS_UA },
        { header: 'Sec-Ch-Ua', operation: 'set', value: '"Not/A)Brand";v="99", "Mobile Safari";v="17"' },
        { header: 'Sec-Ch-Ua-Mobile', operation: 'set', value: '?1' },
        { header: 'Sec-Ch-Ua-Platform', operation: 'set', value: '"iOS"' },
      ],
    },
    condition: {
      requestDomains: domains,
      ...(desktopHosts.length ? { excludedRequestDomains: desktopHosts } : {}),
      resourceTypes: ['sub_frame', 'xmlhttprequest', 'script', 'stylesheet', 'image', 'media', 'font', 'other'],
    },
  };
}

/**
 * Sites that answer differently when Sec-Fetch-Dest says "iframe", whatever
 * the framing headers are: Facebook sends an error page with status 400, and
 * Instagram's app starts on "Page not found".
 */
const FRAME_AVERSE_HOSTS = ['facebook.com', 'instagram.com'];

function loadAsPageRule(requestDomains) {
  const domains = requestDomains.filter((d) => FRAME_AVERSE_HOSTS.includes(d));
  if (!domains.length) return null;

  return {
    id: RULE_IDS.loadAsPage,
    priority: 4,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [{ header: 'Sec-Fetch-Dest', operation: 'set', value: 'document' }],
    },
    condition: { requestDomains: domains, resourceTypes: ['sub_frame'] },
  };
}

/** Tabs showing the panel as a page of its own (window mode, or the tests). */
async function panelTabIds() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  return contexts
    .filter((c) => c.tabId >= 0 && isPanelUrl(c.documentUrl))
    .map((c) => c.tabId);
}

const isPanelUrl = (url) => (url || '').startsWith(chrome.runtime.getURL('sidepanel.html'));

const SEEN_KEY = 'seenPanelTabIds';

/** Tab ids that this browser was seen to use for the panel's own frames. */
async function seenPanelTabIds() {
  const { [SEEN_KEY]: seen = [] } = await chrome.storage.session.get(SEEN_KEY);
  const usable = await Promise.all(seen.map((id) => chrome.tabs.get(id).then(
    // A real tab counts only while it shows the panel. The browser may number
    // its side panel after the page next to it, which must keep its protection.
    (tab) => isPanelUrl(tab.url),
    () => true, // not a tab at all, so it is the side panel
  )));
  return seen.filter((_, i) => usable[i]);
}

/** Notes the tab id of the panel's frames when it is not the usual -1. */
function watchPanelTabId() {
  const checked = new Set([-1]);
  chrome.webRequest.onBeforeRequest.addListener(({ tabId, initiator }) => {
    if (initiator !== location.origin || checked.has(tabId)) return;
    checked.add(tabId);
    pending = pending.then(async () => {
      const { [SEEN_KEY]: seen = [] } = await chrome.storage.session.get(SEEN_KEY);
      if (!seen.includes(tabId)) await chrome.storage.session.set({ [SEEN_KEY]: [...seen, tabId] });
    }).catch((error) => console.error(error));
    refresh();
  }, { urls: ['<all_urls>'], types: ['sub_frame'] });
}

async function writeRules(sources) {
  const pinnedSites = Array.isArray(sources) ? sources : sources?.pinnedSites;
  const extraUrls = Array.isArray(sources)
    ? []
    : [sources?.aiProvider, sources?.defaultSearchEngine].filter(Boolean);
  const desktopHosts = (!Array.isArray(sources) && sources?.desktopSites) || [];
  const requestDomains = hostnames(pinnedSites, extraUrls);
  // Media hosts stay on their desktop player (see DESKTOP_UA_HOSTS), so keep
  // them out of the mobile-UA rule while still stripping framing headers.
  const mobileDomains = requestDomains.filter((d) => !isDesktopUaHost(d));

  try {
    const tabIds = [...new Set([-1, ...await panelTabIds(), ...await seenPanelTabIds()])];
    const rules = requestDomains.length
      ? [
          stripFramingHeadersRule(requestDomains),
          mobileDomains.length ? spoofMobileUserAgentRule(mobileDomains, desktopHosts) : null,
          spoofInstagramAssetsRule(requestDomains, desktopHosts),
          loadAsPageRule(requestDomains),
        ].filter(Boolean)
      : [];
    const only = (rule, idOffset, condition) => ({
      ...rule, id: rule.id + idOffset, condition: { ...rule.condition, ...condition },
    });
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: ALL_RULE_IDS,
      addRules: rules.flatMap((rule) => [
        only(rule, 0, { tabIds }),
        only(rule, BY_INITIATOR, { initiatorDomains: [chrome.runtime.id] }),
      ]),
    });
  } catch (error) {
    console.error('Error syncing framing rules:', error);
  }
}

let pending = Promise.resolve();

/**
 * Rewrites the ruleset to match the frames this panel creates: pinned sites
 * plus the AI provider and search engine, which live in their own frames but
 * are never part of pinnedSites. Calls run in order, so the last one wins.
 *
 * Accepts either the legacy pinned-sites array or
 * { pinnedSites, aiProvider, defaultSearchEngine, desktopSites }.
 */
function sync(sources) {
  pending = pending.then(() => writeRules(sources));
  return pending;
}

const RULE_KEYS = ['pinnedSites', 'aiProvider', 'defaultSearchEngine', 'desktopSites'];
let ruleFallbacks = {};

/**
 * Brings the rules in line with storage. Await this before pointing a frame at
 * a site that was only just saved: loading first races the rule, and the site
 * then refuses to be framed or gets the wrong user agent.
 */
async function refresh() {
  try {
    const stored = await chrome.storage.local.get(RULE_KEYS);
    await sync({
      pinnedSites: stored.pinnedSites || [],
      aiProvider: stored.aiProvider || ruleFallbacks.aiProvider,
      defaultSearchEngine: stored.defaultSearchEngine || ruleFallbacks.defaultSearchEngine,
      desktopSites: stored.desktopSites || [],
    });
  } catch (error) {
    console.error('Error reading framed sites for rules:', error);
  }
}

/** Up to 1.2.0 the rules were dynamic: persistent, and active in every tab. */
async function removeLegacyRules() {
  try {
    const old = await chrome.declarativeNetRequest.getDynamicRules();
    if (old.length) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id) });
    }
  } catch (error) {
    console.error('Error removing old framing rules:', error);
  }
}

/**
 * Seeds from current storage and keeps up with every writer of the framed
 * URLs, including the background context menu and the welcome modals.
 * `fallbacks` covers first run, before the welcome flow has stored anything.
 * Resolves once the rules are in place.
 */
function install(fallbacks) {
  ruleFallbacks = fallbacks || {};
  watchPanelTabId();
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && RULE_KEYS.some((k) => changes[k])) refresh();
  });
  return refresh();
}

globalThis.SidekickFrameRules = {
  install, refresh, sync, removeLegacyRules, hostnames, registrableDomain, RULE_IDS, isDesktopUaHost,
};
