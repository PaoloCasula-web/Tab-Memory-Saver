const qs = (s) => document.querySelector(s);

async function loadSettings() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
  if (res?.ok && res.data) {
    qs('#minutes').value = Number(res.data.inactivityMinutes) || 5;
    qs('#ignorePinned').checked = !!res.data.ignorePinned;
    qs('#ignoreAudible').checked = !!res.data.ignoreAudible;
  }
}

async function saveSettings() {
  const inactivityMinutes = Number(qs('#minutes').value) || 5;
  const ignorePinned = qs('#ignorePinned').checked;
  const ignoreAudible = qs('#ignoreAudible').checked;

  await chrome.runtime.sendMessage({
    type: 'SET_SETTINGS',
    data: { inactivityMinutes, ignorePinned, ignoreAudible }
  });
  window.close();
}

async function snoozeAll() {
  await chrome.runtime.sendMessage({ type: 'SNOOZE_ALL' });
  window.close();
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  qs('#save').addEventListener('click', saveSettings);
  qs('#snooze').addEventListener('click', snoozeAll);
});
