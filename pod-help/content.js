/**
 * pod-help Content Script
 * Automatically listens to YouTube podcasts (Transcript Sync + Live Captions or Live Mic),
 * detects only hard words, and displays spontaneous on-time meanings & explanations.
 */
(function () {
  "use strict";

  const STATE = {
    isListening: true,
    isPanelVisible: true,
    isMinimized: false,
    listenMode: "auto", // "auto" | "mic"
    sensitivity: "balanced", // "strict" | "balanced" | "broad"
    currentVideoId: null,
    lastUrl: window.location.href,
    captionEvents: [],
    hasTracks: true,
    lastCaptionWindowKey: "",
    lastDomCaptionText: "",
    domFlushTimer: null,
    detectedMap: new Map(),
    checkedWords: new Set(),
    pendingQueue: [],
    inFlightCount: 0,
    speechRecognition: null,
    syncTimer: null,
    captionObserver: null,
    ccFallbackTimer: null
  };

  // Everyday English & podcast filler words to skip instantly (0 network calls)
  const COMMON_WORDS = new Set([
    "that", "this", "with", "from", "they", "have", "were", "been", "their",
    "what", "when", "where", "which", "while", "there", "these", "those",
    "will", "would", "could", "should", "about", "after", "before", "into",
    "over", "under", "again", "further", "then", "once", "here", "more",
    "most", "other", "some", "such", "only", "same", "than", "very", "just",
    "like", "also", "back", "even", "good", "well", "want", "know", "think",
    "make", "take", "come", "look", "give", "find", "tell", "work", "call",
    "need", "feel", "become", "leave", "mean", "keep", "begin", "seem",
    "help", "talk", "turn", "start", "show", "hear", "play", "move", "live",
    "believe", "hold", "bring", "happen", "write", "provide", "stand", "lose",
    "meet", "include", "continue", "learn", "change", "lead", "understand",
    "watch", "follow", "stop", "create", "speak", "read", "allow", "spend",
    "grow", "open", "walk", "offer", "remember", "love", "consider", "appear",
    "wait", "serve", "send", "expect", "build", "stay", "fall", "reach",
    "kill", "remain", "suggest", "raise", "pass", "sell", "require", "report",
    "decide", "pull", "break", "your", "yours", "mine", "ours", "them",
    "whose", "whom", "might", "must", "shall", "does", "done", "went", "gone",
    "idea", "goal", "rule", "role", "view", "news", "team", "club", "game",
    "song", "film", "line", "step", "sign", "form", "part", "kind", "sort",
    "type", "case", "fact", "area", "size", "rate", "cost", "risk", "care",
    "life", "year", "month", "week", "hour", "half", "twice", "soon", "late",
    "fast", "slow", "hard", "soft", "dark", "deep", "wide", "high", "real",
    "true", "sure", "fine", "nice", "cool", "okay", "yeah", "much", "many",
    "away", "down", "mind", "body", "head", "hand", "side", "room", "door",
    "food", "hope", "fear", "pain", "plan", "book", "page", "word", "name",
    "place", "point", "thing", "stuff", "group", "water", "house", "home",
    "school", "company", "business", "market", "money", "dollar", "percent",
    "number", "million", "billion", "hundred", "thousand", "time", "today",
    "tomorrow", "yesterday", "morning", "evening", "night", "tonight", "weekend",
    "second", "minute", "question", "answer", "problem", "reason", "example",
    "story", "history", "system", "program", "process", "level", "world",
    "country", "state", "city", "people", "person", "friend", "family",
    "something", "everything", "anything", "nothing", "everyone", "everybody",
    "someone", "anyone", "nobody", "sometimes", "always", "never", "often",
    "usually", "really", "actually", "basically", "literally", "obviously",
    "definitely", "especially", "probably", "clearly", "quickly", "slowly",
    "simply", "totally", "honestly", "seriously", "finally", "recently",
    "currently", "suddenly", "already", "instead", "however", "whether",
    "perhaps", "because", "through", "another", "between", "without",
    "around", "during", "within", "across", "behind", "toward", "against",
    "outside", "inside", "forward", "together", "though", "almost", "enough",
    "video", "podcast", "youtube", "channel", "episode", "subscribe", "comment",
    "share", "great", "better", "best", "right", "wrong", "little", "small",
    "large", "long", "short", "early", "easy", "false", "full", "free", "able",
    "different", "important", "interesting", "amazing", "awesome", "pretty",
    "first", "third", "last", "next", "every", "both", "each", "either",
    "neither", "english", "america", "american", "music", "sound", "voice",
    "laugh", "smile", "thank", "thanks", "please", "sorry", "hello", "welcome",
    "check", "guess", "suppose", "explain", "describe", "discuss", "mention",
    "notice", "realize", "agree", "disagree", "support", "focus", "cause",
    "effect", "result", "value", "power", "force", "space", "light", "heart",
    "sense", "order", "issue", "event", "study", "class", "staff",
    "drive", "sleep", "drink", "watch", "listen", "dream", "clean", "clear",
    "close", "cover", "cross", "enjoy", "enter", "exist", "fight", "finish",
    "forget", "handle", "imagine", "improve", "involve", "manage", "matter",
    "parent", "child", "children", "woman", "women", "father", "mother",
    "brother", "sister", "doctor", "teacher", "student", "player", "worker",
    "leader", "member", "office", "center", "street", "ground", "table",
    "chair", "phone", "screen", "camera", "button", "window", "picture",
    "computer", "internet", "website", "social", "media", "public", "private",
    "personal", "general", "special", "common", "simple", "single", "double",
    "normal", "natural", "physical", "human", "local", "global", "national",
    "modern", "future", "recent", "direct", "exact", "certain", "possible",
    "available", "similar", "likely", "ready", "happy", "angry", "afraid"
  ]);

  function isCommonWord(w) {
    if (COMMON_WORDS.has(w)) return true;
    if (w.endsWith("s") && COMMON_WORDS.has(w.slice(0, -1))) return true;
    if (w.endsWith("es") && COMMON_WORDS.has(w.slice(0, -2))) return true;
    if (w.endsWith("ed") && (COMMON_WORDS.has(w.slice(0, -2)) || COMMON_WORDS.has(w.slice(0, -1)))) return true;
    if (w.endsWith("ing") && (COMMON_WORDS.has(w.slice(0, -3)) || COMMON_WORDS.has(w.slice(0, -3) + "e"))) return true;
    if (w.endsWith("ly") && COMMON_WORDS.has(w.slice(0, -2))) return true;
    return false;
  }

  let panelEl = null;
  let fabEl = null;

  function injectPageBridge() {
    if (document.getElementById("pod-help-bridge-script")) return;
    const script = document.createElement("script");
    script.id = "pod-help-bridge-script";
    script.src = chrome.runtime.getURL("page-bridge.js");
    (document.head || document.documentElement).appendChild(script);
  }

  function formatTimestamp(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }

  function getVideoElement() {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function getCurrentVideoId() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("v")) return params.get("v");
    const m = window.location.pathname.match(/^\/(shorts|live)\/([^/?]+)/);
    return m ? m[2] : null;
  }

  function isWatchPage() {
    const p = window.location.pathname;
    return (p === "/watch" || p.startsWith("/shorts/") || p.startsWith("/live/")) && !!getCurrentVideoId();
  }

  // --- UI Construction ---
  function createUI() {
    if (!document.body) {
      setTimeout(createUI, 250);
      return;
    }
    if (document.getElementById("pod-help-panel")) return;

    panelEl = document.createElement("div");
    panelEl.id = "pod-help-panel";
    panelEl.innerHTML = `
      <div class="pod-help-header" id="pod-help-drag-handle">
        <div class="pod-help-brand">
          <span class="pod-help-logo-dot" id="pod-help-dot"></span>
          <span>pod-help</span>
          <span class="pod-help-status-pill" id="pod-help-status">Listening</span>
        </div>
        <div class="pod-help-header-actions">
          <button class="pod-help-icon-btn" id="pod-help-clear-btn" title="Clear list">🗑</button>
          <button class="pod-help-icon-btn" id="pod-help-min-btn" title="Minimize">—</button>
          <button class="pod-help-icon-btn" id="pod-help-close-btn" title="Hide panel">✕</button>
        </div>
      </div>
      <div class="pod-help-body">
        <div class="pod-help-controls">
          <button class="pod-help-toggle-btn" id="pod-help-listen-btn">Pause Listening</button>
          <select class="pod-help-mode-select" id="pod-help-mode-select" title="Listening Source">
            <option value="auto">YouTube Sync</option>
            <option value="mic">Live Mic</option>
          </select>
        </div>
        <div class="pod-help-transcript-strip" id="pod-help-transcript">
          <strong>Live:</strong> Listening for hard words in this podcast...
        </div>
        <div class="pod-help-cards" id="pod-help-cards">
          <div class="pod-help-empty">
            <div class="pod-help-empty-title">Live Hard-Word Explainer Active</div>
            Play the podcast — hard words will automatically appear here with on-time meanings and plain explanations.
          </div>
        </div>
      </div>
    `;

    fabEl = document.createElement("button");
    fabEl.id = "pod-help-fab";
    fabEl.className = "pod-help-hidden";
    fabEl.innerHTML = `<span>🎧</span><span>pod-help</span>`;

    document.body.appendChild(panelEl);
    document.body.appendChild(fabEl);

    bindUIEvents();
    makeDraggable(panelEl, panelEl.querySelector("#pod-help-drag-handle"));
    syncUIState();
  }

  function makeDraggable(target, handle) {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let origRight = 18;
    let origTop = 68;

    handle.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = target.getBoundingClientRect();
      origTop = rect.top;
      origRight = window.innerWidth - rect.right;
      e.preventDefault();
    });

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newTop = Math.max(10, Math.min(window.innerHeight - 60, origTop + dy));
      const newRight = Math.max(10, Math.min(window.innerWidth - 120, origRight - dx));
      target.style.top = `${newTop}px`;
      target.style.right = `${newRight}px`;
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
    });
  }

  function bindUIEvents() {
    panelEl.querySelector("#pod-help-listen-btn").addEventListener("click", () => {
      setListening(!STATE.isListening);
    });

    panelEl.querySelector("#pod-help-mode-select").addEventListener("change", (e) => {
      STATE.listenMode = e.target.value;
      chrome.storage.local.set({ listenMode: STATE.listenMode });
      if (STATE.isListening) {
        stopListeningEngines();
        startListeningEngines();
      }
    });

    panelEl.querySelector("#pod-help-clear-btn").addEventListener("click", () => {
      STATE.detectedMap.clear();
      STATE.checkedWords.clear();
      chrome.storage.local.set({ sessionWords: [] });
      renderCards();
    });

    panelEl.querySelector("#pod-help-min-btn").addEventListener("click", () => {
      STATE.isMinimized = !STATE.isMinimized;
      panelEl.classList.toggle("pod-help-minimized", STATE.isMinimized);
    });

    panelEl.querySelector("#pod-help-close-btn").addEventListener("click", () => {
      setPanelVisible(false);
    });

    fabEl.addEventListener("click", () => {
      setPanelVisible(true);
    });
  }

  function setPanelVisible(visible) {
    STATE.isPanelVisible = visible;
    chrome.storage.local.set({ isPanelVisible: visible });
    syncUIState();
  }

  function setListening(listening) {
    STATE.isListening = listening;
    chrome.storage.local.set({ isListening: listening });
    if (listening) {
      startListeningEngines();
    } else {
      stopListeningEngines();
    }
    syncUIState();
  }

  function syncUIState() {
    if (!panelEl || !fabEl) return;
    const onWatch = isWatchPage();

    if (!onWatch) {
      panelEl.classList.add("pod-help-hidden");
      fabEl.classList.add("pod-help-hidden");
      return;
    }

    panelEl.classList.toggle("pod-help-hidden", !STATE.isPanelVisible);
    fabEl.classList.toggle("pod-help-hidden", STATE.isPanelVisible);

    const dot = panelEl.querySelector("#pod-help-dot");
    const status = panelEl.querySelector("#pod-help-status");
    const btn = panelEl.querySelector("#pod-help-listen-btn");
    const modeSel = panelEl.querySelector("#pod-help-mode-select");

    dot.classList.toggle("listening", STATE.isListening);
    status.textContent = STATE.isListening ? "Listening" : "Paused";
    status.classList.toggle("active", STATE.isListening);
    btn.textContent = STATE.isListening ? "Pause Listening" : "Resume Listening";
    btn.classList.toggle("listening", STATE.isListening);
    modeSel.value = STATE.listenMode;
  }

  // --- Spontaneous Hard-Word Cards ---
  function addExplainedWord(entry, contextSentence = "") {
    if (!entry || !entry.term) return;
    const key = (entry.rawWord || entry.term).toLowerCase();
    const video = getVideoElement();
    const currentSeconds = video ? video.currentTime : 0;

    if (STATE.detectedMap.has(key)) return;

    const record = {
      ...entry,
      context: contextSentence,
      seconds: currentSeconds,
      timeLabel: formatTimestamp(currentSeconds),
      isNew: true
    };

    STATE.detectedMap.set(key, record);

    const latestList = Array.from(STATE.detectedMap.values()).slice(-30).reverse();
    chrome.storage.local.set({ sessionWords: latestList });

    renderCards();
  }

  function highlightWordInContext(sentence, word) {
    const safeSentence = escapeHtml(sentence);
    if (!word) return safeSentence;
    const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b(${escapedWord})\\b`, "gi");
    return safeSentence.replace(regex, `<mark class="pod-help-mark">$1</mark>`);
  }

  function renderCards() {
    if (!panelEl) return;
    const container = panelEl.querySelector("#pod-help-cards");

    if (STATE.detectedMap.size === 0) {
      container.innerHTML = `
        <div class="pod-help-empty">
          <div class="pod-help-empty-title">Live Hard-Word Explainer Active</div>
          Play the podcast — hard words will automatically appear here with on-time meanings and plain explanations.
        </div>
      `;
      return;
    }

    const items = Array.from(STATE.detectedMap.values()).reverse();
    container.innerHTML = "";

    for (const item of items) {
      const card = document.createElement("div");
      card.className = `pod-help-card${item.isNew ? " is-new" : ""}`;

      const badgeText = [item.level, item.partOfSpeech].filter(Boolean).join(" • ");

      card.innerHTML = `
        <div class="pod-help-card-top">
          <div class="pod-help-term-wrap">
            <span class="pod-help-term">${escapeHtml(item.term)}</span>
            ${item.phonetic ? `<span class="pod-help-phonetic">${escapeHtml(item.phonetic)}</span>` : ""}
          </div>
          <div class="pod-help-meta">
            <span class="pod-help-cat">${escapeHtml(badgeText || "Hard Word")}</span>
            <button class="pod-help-time" title="Jump to ${item.timeLabel} in video">${item.timeLabel}</button>
          </div>
        </div>
        <div class="pod-help-meaning">${escapeHtml(item.meaning)}</div>
        ${item.explanation ? `<div class="pod-help-explanation"><strong>Explained:</strong> ${escapeHtml(item.explanation)}</div>` : ""}
        ${item.context ? `<div class="pod-help-example">Heard: "${highlightWordInContext(item.context, item.rawWord || item.term)}"</div>` : (item.example ? `<div class="pod-help-example">"${escapeHtml(item.example)}"</div>` : "")}
      `;

      card.querySelector(".pod-help-time").addEventListener("click", () => {
        const video = getVideoElement();
        if (video && Number.isFinite(item.seconds)) {
          video.currentTime = Math.max(0, item.seconds - 2);
          video.play().catch(() => {});
        }
      });

      container.appendChild(card);
      item.isNew = false;
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateTranscriptStrip(text, label = "Listening:") {
    if (!panelEl || !text) return;
    const strip = panelEl.querySelector("#pod-help-transcript");
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    strip.innerHTML = `<strong>${escapeHtml(label)}</strong> ${escapeHtml(clean)}`;
  }

  // --- Fast Lookup Queue ---
  function enqueueWordLookup(word, contextSentence) {
    STATE.pendingQueue.push({ word, contextSentence });
    drainQueue();
  }

  function drainQueue() {
    while (STATE.inFlightCount < 5 && STATE.pendingQueue.length > 0) {
      const task = STATE.pendingQueue.shift();
      STATE.inFlightCount += 1;

      chrome.runtime.sendMessage(
        {
          type: "EXPLAIN_WORD",
          word: task.word,
          sensitivity: STATE.sensitivity
        },
        (resp) => {
          STATE.inFlightCount -= 1;
          if (!chrome.runtime.lastError && resp && resp.found && resp.entry) {
            addExplainedWord(resp.entry, task.contextSentence);
          }
          drainQueue();
        }
      );
    }
  }

  function processSpokenText(text, isPartialStream = false) {
    if (!text || !text.trim()) return;
    const clean = text.replace(/\s+/g, " ").trim();
    updateTranscriptStrip(clean);

    let textToAnalyze = clean;
    if (isPartialStream) {
      const lastSpace = clean.lastIndexOf(" ");
      if (lastSpace > 0) {
        textToAnalyze = clean.slice(0, lastSpace);
      } else {
        return;
      }
    }

    const words = textToAnalyze.toLowerCase().match(/[a-z]{4,}/g) || [];
    for (const w of words) {
      if (isCommonWord(w)) continue;
      if (STATE.checkedWords.has(w) || STATE.detectedMap.has(w)) continue;
      STATE.checkedWords.add(w);
      enqueueWordLookup(w, clean);
    }
  }

  function ensureYouTubeCaptionsOn() {
    const ccBtn = document.querySelector(".ytp-subtitles-button");
    if (!ccBtn) return false;
    const isPressed = ccBtn.getAttribute("aria-pressed") === "true";
    const isDisabled = ccBtn.disabled || ccBtn.getAttribute("aria-disabled") === "true";
    if (isDisabled) return false;
    if (!isPressed) {
      ccBtn.click();
    }
    return true;
  }

  function readVisibleYouTubeCaptions() {
    const segments = document.querySelectorAll(".ytp-caption-segment");
    if (!segments.length) return;
    const text = Array.from(segments)
      .map((s) => s.textContent)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (text && text !== STATE.lastDomCaptionText) {
      STATE.lastDomCaptionText = text;
      processSpokenText(text, true);

      if (STATE.domFlushTimer) clearTimeout(STATE.domFlushTimer);
      STATE.domFlushTimer = setTimeout(() => {
        if (STATE.isListening && STATE.lastDomCaptionText === text) {
          processSpokenText(text, false);
        }
      }, 400);
    }
  }

  // --- Listening Engines ---
  function startListeningEngines() {
    stopListeningEngines();
    if (!isWatchPage()) return;

    if (STATE.listenMode === "mic") {
      startMicListening();
    } else {
      startAutoSyncListening();
    }
  }

  function stopListeningEngines() {
    if (STATE.syncTimer) {
      clearInterval(STATE.syncTimer);
      STATE.syncTimer = null;
    }
    if (STATE.ccFallbackTimer) {
      clearTimeout(STATE.ccFallbackTimer);
      STATE.ccFallbackTimer = null;
    }
    if (STATE.domFlushTimer) {
      clearTimeout(STATE.domFlushTimer);
      STATE.domFlushTimer = null;
    }
    if (STATE.captionObserver) {
      STATE.captionObserver.disconnect();
      STATE.captionObserver = null;
    }
    if (STATE.speechRecognition) {
      try {
        STATE.speechRecognition.onend = null;
        STATE.speechRecognition.stop();
      } catch (_) {}
      STATE.speechRecognition = null;
    }
  }

  function startAutoSyncListening() {
    updateTranscriptStrip("Syncing with YouTube audio captions...", "Status:");
    window.postMessage({ type: "POD_HELP_REQUEST_TRACKS", force: true }, "*");

    STATE.syncTimer = setInterval(() => {
      if (!STATE.isListening) return;

      const video = getVideoElement();
      if (video && STATE.captionEvents.length > 0) {
        const nowMs = video.currentTime * 1000;
        const windowStart = Math.max(0, nowMs - 2000);
        const windowEnd = nowMs + 600;

        const activeLines = [];
        for (const ev of STATE.captionEvents) {
          const evEnd = ev.startMs + ev.durationMs;
          if (evEnd >= windowStart && ev.startMs <= windowEnd) {
            activeLines.push(ev.text);
          }
        }

        const combined = activeLines.join(" ").trim();
        if (combined && combined !== STATE.lastCaptionWindowKey) {
          STATE.lastCaptionWindowKey = combined;
          processSpokenText(combined, false);
        }
      } else {
        readVisibleYouTubeCaptions();
      }
    }, 250);

    STATE.captionObserver = new MutationObserver(() => {
      if (!STATE.isListening) return;
      readVisibleYouTubeCaptions();
    });

    STATE.captionObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    STATE.ccFallbackTimer = setTimeout(() => {
      if (!STATE.isListening || STATE.listenMode !== "auto") return;
      if (STATE.captionEvents.length === 0) {
        updateTranscriptStrip("Listening directly to video audio...", "Status:");
        startMicListening(true);
      }
    }, 1500);
  }

  function startMicListening(isFallback = false) {
    if (STATE.speechRecognition) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      updateTranscriptStrip("Speech Recognition is not supported in this browser.", "Notice:");
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";

    rec.onresult = (event) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += transcript + " ";
        } else {
          interimChunk += transcript + " ";
        }
      }
      if (finalChunk.trim()) {
        processSpokenText(finalChunk.trim(), false);
      } else if (interimChunk.trim()) {
        processSpokenText(interimChunk.trim(), true);
      }
    };

    rec.onerror = (e) => {
      updateTranscriptStrip(`Audio listener notice: ${e.error}`, "Notice:");
    };

    rec.onend = () => {
      if (STATE.isListening && (STATE.listenMode === "mic" || (isFallback && STATE.captionEvents.length === 0))) {
        try {
          rec.start();
        } catch (_) {}
      }
    };

    try {
      rec.start();
      STATE.speechRecognition = rec;
      updateTranscriptStrip(
        isFallback ? "Listening directly to video audio..." : "Microphone listening active — explaining hard words...",
        "Status:"
      );
    } catch (err) {
      updateTranscriptStrip(`Could not start audio listener: ${err.message}`, "Notice:");
    }
  }

  // Receive parsed caption events from page-bridge.js
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;

    if (event.data.type === "POD_HELP_BRIDGE_READY") {
      if (STATE.isListening && STATE.listenMode === "auto") {
        window.postMessage({ type: "POD_HELP_REQUEST_TRACKS", force: true }, "*");
      }
      return;
    }

    if (event.data.type === "POD_HELP_CAPTION_EVENTS") {
      const { videoId, events, hasTracks } = event.data;
      if (!videoId || videoId !== getCurrentVideoId()) return;
      STATE.hasTracks = !!hasTracks;
      if (Array.isArray(events) && events.length > 0) {
        STATE.captionEvents = events;
        if (STATE.listenMode === "auto" && STATE.speechRecognition) {
          try {
            STATE.speechRecognition.onend = null;
            STATE.speechRecognition.stop();
          } catch (_) {}
          STATE.speechRecognition = null;
        }
        if (STATE.isListening) {
          updateTranscriptStrip("Listening to video audio — explaining hard words...", "Status:");
        }
      }
    }
  });

  // Listen to messages from popup.js
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === "POD_HELP_GET_STATE") {
      sendResponse({
        isListening: STATE.isListening,
        isPanelVisible: STATE.isPanelVisible,
        listenMode: STATE.listenMode,
        sensitivity: STATE.sensitivity,
        detectedCount: STATE.detectedMap.size,
        words: Array.from(STATE.detectedMap.values()).reverse()
      });
    } else if (msg.type === "POD_HELP_SET_LISTENING") {
      setListening(!!msg.value);
      sendResponse({ ok: true });
    } else if (msg.type === "POD_HELP_SET_PANEL") {
      setPanelVisible(!!msg.value);
      sendResponse({ ok: true });
    } else if (msg.type === "POD_HELP_SET_MODE") {
      STATE.listenMode = msg.value === "mic" ? "mic" : "auto";
      if (STATE.isListening) startListeningEngines();
      syncUIState();
      sendResponse({ ok: true });
    } else if (msg.type === "POD_HELP_SET_SENSITIVITY") {
      STATE.sensitivity = msg.value || "balanced";
      sendResponse({ ok: true });
    }
  });

  // Handle YouTube SPA Navigation
  function onNavigate() {
    createUI();
    const newId = getCurrentVideoId();
    if (newId !== STATE.currentVideoId) {
      STATE.currentVideoId = newId;
      STATE.captionEvents = [];
      STATE.lastCaptionWindowKey = "";
      STATE.lastDomCaptionText = "";
      STATE.detectedMap.clear();
      STATE.checkedWords.clear();
      STATE.pendingQueue = [];
      chrome.storage.local.set({ sessionWords: [] });
      renderCards();
      if (isWatchPage() && STATE.isListening) {
        startListeningEngines();
      }
    }
    syncUIState();
  }

  async function init() {
    injectPageBridge();
    createUI();

    const stored = await chrome.storage.local.get({
      isListening: true,
      isPanelVisible: true,
      listenMode: "auto",
      sensitivity: "balanced"
    });

    STATE.isListening = stored.isListening;
    STATE.isPanelVisible = stored.isPanelVisible;
    STATE.listenMode = stored.listenMode;
    STATE.sensitivity = stored.sensitivity;
    STATE.currentVideoId = getCurrentVideoId();

    syncUIState();
    if (STATE.isListening && isWatchPage()) {
      startListeningEngines();
    }

    window.addEventListener("yt-navigate-finish", onNavigate);
    setInterval(() => {
      if (window.location.href !== STATE.lastUrl) {
        STATE.lastUrl = window.location.href;
        onNavigate();
      }
    }, 800);
  }

  init();
})();
