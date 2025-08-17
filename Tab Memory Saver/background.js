// Tab Memory Saver — background (service worker)

// Defaults
const DEFAULTS = {
  inactivityMinutes: 5,      // discard after 5 minutes of inactivity
  ignorePinned: true,        // don't touch pinned tabs
  ignoreAudible: true        // don't discard tabs that are currently playing audio
};

// Create an alarm that ticks every minute
function ensureAlarm() {
  chrome.alarms.clear('tms_ticker', () => {
    chrome.alarms.create('tms_ticker', { periodInMinutes: 1 });
  });
}

// Discard logic
async function discardInactiveTabs() {
  const { inactivityMinutes, ignorePinned, ignoreAudible } = await chrome.storage.sync.get(DEFAULTS);
  const limitMs = Math.max(1, Number(inactivityMinutes)) * 60 * 1000; // safety clamp

  const tabs = await chrome.tabs.query({});
  const now = Date.now();

  for (const tab of tabs) {
    // Skip invalid/privileged tabs
    if (!tab || tab.id == null) continue;

    // Skip active, already discarded, or special cases
    if (tab.active) continue;
    if (tab.discarded) continue;
    if (ignorePinned && tab.pinned) continue;
    if (ignoreAudible && tab.audible) continue;

    // Use Chrome's own lastAccessed timestamp (ms since epoch)
    // If lastAccessed is undefined (rare), treat as recently used.
    const last = typeof tab.lastAccessed === 'number' ? tab.lastAccessed : now;
    const inactiveMs = now - last;

    if (inactiveMs >= limitMs) {
      try {
        await chrome.tabs.discard(tab.id);
        // Optionally: console.log(`[TMS] Discarded: ${tab.title}`);
      } catch (e) {
        // Ignore if discard fails (pinned/active/permissions)
        // console.warn('[TMS] Discard failed', e);
      }
    }
  }
}

// Snooze all (except current)
async function snoozeAllExceptActive() {
  const tabs = await chrome.tabs.query({});
  const activeTab = tabs.find(t => t.active && t.highlighted);

  for (const tab of tabs) {
    if (!tab || tab.id == null) continue;
    if (activeTab && tab.id === activeTab.id) continue;
    if (tab.discarded) continue;
    try {
      await chrome.tabs.discard(tab.id);
    } catch (e) {}
  }
}

// Handle popup requests
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg?.type === 'SNOOZE_ALL') {
      await snoozeAllExceptActive();
      sendResponse({ ok: true });
    } else if (msg?.type === 'GET_SETTINGS') {
      const data = await chrome.storage.sync.get(DEFAULTS);
      sendResponse({ ok: true, data });
    } else if (msg?.type === 'SET_SETTINGS') {
      const next = {
        inactivityMinutes: Math.max(1, Number(msg.data?.inactivityMinutes || DEFAULTS.inactivityMinutes)),
        ignorePinned: Boolean(msg.data?.ignorePinned),
        ignoreAudible: Boolean(msg.data?.ignoreAudible)
      };
      await chrome.storage.sync.set(next);
      // Run immediately with updated setting
      discardInactiveTabs();
      sendResponse({ ok: true });
    }
  })();
  // Keep channel open for async response
  return true;
});

// Alarm tick
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'tms_ticker') {
    discardInactiveTabs();
  }
});

// Install/Update bootstrap
chrome.runtime.onInstalled.addListener(async () => {
  // Initialize defaults if not present
  const existing = await chrome.storage.sync.get(Object.keys(DEFAULTS));
  const init = { ...DEFAULTS, ...existing };
  await chrome.storage.sync.set(init);
  ensureAlarm();
  // First pass
  discardInactiveTabs();
});

// Also ensure alarm when the SW wakes up
ensureAlarm();
