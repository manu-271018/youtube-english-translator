/**
 * pod-help Popup Script
 */
(function () {
  "use strict";

  const toggleListening = document.getElementById("toggle-listening");
  const togglePanel = document.getElementById("toggle-panel");
  const selectMode = document.getElementById("select-mode");
  const selectSensitivity = document.getElementById("select-sensitivity");
  const badge = document.getElementById("explained-count-badge");
  const wordsListEl = document.getElementById("live-words-list");

  function sendToActiveYouTubeTab(message, cb) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id || !tab.url || !tab.url.includes("youtube.com")) return;
      chrome.tabs.sendMessage(tab.id, message, (resp) => {
        if (chrome.runtime.lastError) return;
        if (cb) cb(resp);
      });
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderWords(words) {
    if (!Array.isArray(words) || words.length === 0) {
      badge.textContent = "0 words";
      wordsListEl.innerHTML = `<div class="empty-msg">Play any YouTube podcast — hard words and their meanings will appear here and in the video side panel automatically.</div>`;
      return;
    }

    badge.textContent = `${words.length} word${words.length === 1 ? "" : "s"}`;
    wordsListEl.innerHTML = words
      .map(
        (w) => `
      <div class="word-item">
        <div class="word-top">
          <span class="word-term">${escapeHtml(w.term)}</span>
          <span class="word-pos">${escapeHtml(w.partOfSpeech || "Word")}</span>
        </div>
        <div class="word-meaning">${escapeHtml(w.meaning)}</div>
        ${w.explanation ? `<div class="word-explain">${escapeHtml(w.explanation)}</div>` : ""}
      </div>
    `
      )
      .join("");
  }

  async function init() {
    const stored = await chrome.storage.local.get({
      isListening: true,
      isPanelVisible: true,
      listenMode: "auto",
      sensitivity: "balanced",
      sessionWords: []
    });

    toggleListening.checked = stored.isListening;
    togglePanel.checked = stored.isPanelVisible;
    selectMode.value = stored.listenMode;
    selectSensitivity.value = stored.sensitivity;
    renderWords(stored.sessionWords);

    sendToActiveYouTubeTab({ type: "POD_HELP_GET_STATE" }, (resp) => {
      if (resp && Array.isArray(resp.words)) {
        renderWords(resp.words);
      }
    });
  }

  toggleListening.addEventListener("change", () => {
    const val = toggleListening.checked;
    chrome.storage.local.set({ isListening: val });
    sendToActiveYouTubeTab({ type: "POD_HELP_SET_LISTENING", value: val });
  });

  togglePanel.addEventListener("change", () => {
    const val = togglePanel.checked;
    chrome.storage.local.set({ isPanelVisible: val });
    sendToActiveYouTubeTab({ type: "POD_HELP_SET_PANEL", value: val });
  });

  selectMode.addEventListener("change", () => {
    const val = selectMode.value;
    chrome.storage.local.set({ listenMode: val });
    sendToActiveYouTubeTab({ type: "POD_HELP_SET_MODE", value: val });
  });

  selectSensitivity.addEventListener("change", () => {
    const val = selectSensitivity.value;
    chrome.storage.local.set({ sensitivity: val });
    sendToActiveYouTubeTab({ type: "POD_HELP_SET_SENSITIVITY", value: val });
  });

  init();
})();
