/**
 * pod-help Page Bridge
 * Runs in YouTube's page context to silently extract spoken audio transcripts
 * (via player captionTracks and YouTube's Innertube get_transcript API)
 * without requiring subtitles (CC) to be turned on.
 */
(function () {
  "use strict";

  let lastFetchedVideoId = null;

  function getVideoId() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("v")) return urlParams.get("v");
    const m = window.location.pathname.match(/^\/(shorts|live)\/([^/?]+)/);
    return m ? m[2] : null;
  }

  function parseXmlCaptions(xmlText) {
    const events = [];
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, "text/xml");
      const nodes = doc.querySelectorAll("text, p");
      nodes.forEach((node) => {
        const text = (node.textContent || "").replace(/\s+/g, " ").trim();
        if (!text) return;
        let startMs = 0;
        let durationMs = 2500;
        if (node.hasAttribute("start")) {
          startMs = parseFloat(node.getAttribute("start")) * 1000;
          durationMs = (parseFloat(node.getAttribute("dur")) || 2.5) * 1000;
        } else if (node.hasAttribute("t")) {
          startMs = parseFloat(node.getAttribute("t"));
          durationMs = parseFloat(node.getAttribute("d")) || 2500;
        }
        events.push({ startMs, durationMs, text });
      });
    } catch (_) {}
    return events;
  }

  function parseJson3Captions(data) {
    const events = [];
    for (const ev of data.events || []) {
      if (!ev.segs) continue;
      const text = ev.segs
        .map((s) => s.utf8 || "")
        .join("")
        .replace(/\n/g, " ")
        .trim();
      if (text) {
        events.push({
          startMs: ev.tStartMs || 0,
          durationMs: ev.dDurationMs || 2500,
          text
        });
      }
    }
    return events;
  }

  function findTranscriptParams(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 15) return null;
    if (obj.getTranscriptEndpoint && typeof obj.getTranscriptEndpoint.params === "string") {
      return obj.getTranscriptEndpoint.params;
    }
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const found = findTranscriptParams(item, depth + 1);
        if (found) return found;
      }
    } else {
      for (const key of Object.keys(obj)) {
        const found = findTranscriptParams(obj[key], depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  function findSegmentsInResponse(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 14) return null;
    if (Array.isArray(obj.initialSegments)) return obj.initialSegments;
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const found = findSegmentsInResponse(item, depth + 1);
        if (found) return found;
      }
    } else {
      for (const key of Object.keys(obj)) {
        const found = findSegmentsInResponse(obj[key], depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  async function fetchInnertubeTranscript(videoId) {
    try {
      let params = null;

      // Check current ytInitialData if it matches this video
      if (window.ytInitialData) {
        const currentPageVid = window.ytInitialData?.currentVideoEndpoint?.watchEndpoint?.videoId;
        if (!currentPageVid || currentPageVid === videoId) {
          params = findTranscriptParams(window.ytInitialData);
        }
      }

      // On SPA navigation, fetch the watch page HTML to get fresh transcript params
      if (!params) {
        const pageRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
          credentials: "include"
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          const match = html.match(/"getTranscriptEndpoint"\s*:\s*\{\s*"params"\s*:\s*"([^"]+)"/);
          if (match && match[1]) {
            params = match[1];
          }
        }
      }

      if (!params) return [];

      const ytcfg = window.ytcfg;
      const apiKey = ytcfg && typeof ytcfg.get === "function" ? ytcfg.get("INNERTUBE_API_KEY") : null;
      const context = ytcfg && typeof ytcfg.get === "function" ? ytcfg.get("INNERTUBE_CONTEXT") : null;
      if (!apiKey || !context) return [];

      const res = await fetch(`https://www.youtube.com/youtubei/v1/get_transcript?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context, params })
      });

      if (!res.ok) return [];
      const data = await res.json();
      const segments = findSegmentsInResponse(data);
      if (!Array.isArray(segments) || segments.length === 0) return [];

      const events = [];
      for (const seg of segments) {
        const renderer = seg?.transcriptSegmentRenderer;
        if (!renderer) continue;
        const startMs = parseInt(renderer.startMs, 10) || 0;
        const endMs = parseInt(renderer.endMs, 10) || startMs + 2500;
        const runs = renderer.snippet?.runs || [];
        const text = runs.map((r) => r.text || "").join("").replace(/\s+/g, " ").trim();
        if (text) {
          events.push({
            startMs,
            durationMs: Math.max(500, endMs - startMs),
            text
          });
        }
      }
      return events;
    } catch (_) {
      return [];
    }
  }

  async function extractAndFetchTracks(force = false) {
    try {
      const videoId = getVideoId();
      if (!videoId) return;
      if (!force && lastFetchedVideoId === videoId) return;

      let playerResponse = null;
      const moviePlayer = document.getElementById("movie_player");
      if (moviePlayer && typeof moviePlayer.getPlayerResponse === "function") {
        const resp = moviePlayer.getPlayerResponse();
        if (!resp?.videoDetails?.videoId || resp.videoDetails.videoId === videoId) {
          playerResponse = resp;
        }
      }
      if (!playerResponse && window.ytInitialPlayerResponse?.videoDetails?.videoId === videoId) {
        playerResponse = window.ytInitialPlayerResponse;
      }

      const tracks =
        playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

      let events = [];

      if (tracks.length > 0) {
        const chosen =
          tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ||
          tracks.find((t) => t.languageCode?.startsWith("en")) ||
          tracks[0];

        if (chosen && chosen.baseUrl) {
          try {
            const jsonUrl = chosen.baseUrl.includes("fmt=")
              ? chosen.baseUrl
              : `${chosen.baseUrl}&fmt=json3`;
            const res = await fetch(jsonUrl, { credentials: "include" });
            const raw = await res.text();
            if (raw && raw.trim().startsWith("{")) {
              events = parseJson3Captions(JSON.parse(raw));
            } else if (raw && raw.trim().startsWith("<")) {
              events = parseXmlCaptions(raw);
            }
          } catch (_) {}

          if (events.length === 0) {
            try {
              const res2 = await fetch(chosen.baseUrl, { credentials: "include" });
              const raw2 = await res2.text();
              if (raw2 && raw2.trim().startsWith("<")) {
                events = parseXmlCaptions(raw2);
              }
            } catch (_) {}
          }
        }
      }

      // Silent Innertube get_transcript fallback (works with subtitles completely OFF)
      if (events.length === 0) {
        events = await fetchInnertubeTranscript(videoId);
      }

      if (events.length > 0) {
        lastFetchedVideoId = videoId;
      }

      window.postMessage(
        {
          type: "POD_HELP_CAPTION_EVENTS",
          videoId,
          events,
          hasTracks: events.length > 0 || tracks.length > 0
        },
        "*"
      );
    } catch (err) {
      window.postMessage(
        {
          type: "POD_HELP_CAPTION_EVENTS",
          videoId: getVideoId(),
          events: [],
          hasTracks: false,
          error: err.message
        },
        "*"
      );
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data && event.data.type === "POD_HELP_REQUEST_TRACKS") {
      extractAndFetchTracks(!!event.data.force);
    }
  });

  window.postMessage({ type: "POD_HELP_BRIDGE_READY" }, "*");
  setTimeout(() => extractAndFetchTracks(false), 600);
})();
