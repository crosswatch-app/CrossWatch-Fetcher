/* src/page/netflix-player.js */
/* CrossWatch Fetcher - Reads the Netflix player inside the page */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const MILLISECONDS = 100_000;

function reading() {
  if (!/\/watch\//.test(location.pathname)) return null;
  const state = window.netflix?.appContext?.state?.playerApp?.getState?.();
  const sessions = Object.values(state?.videoPlayer?.playbackStateBySessionId || {}).filter(row => row?.videoId && row.duration > 0);
  const session = sessions.find(row => row.playing) || sessions.find(row => !row.paused) || sessions[0];
  if (!session) return null;
  const scale = session.duration > MILLISECONDS ? 1000 : 1;
  return {key:String(session.videoId), paused:!!session.paused, position:session.currentTime / scale, duration:session.duration / scale,
    profile:window.netflix?.reactContext?.models?.userInfo?.data?.userGuid || ""};
}

let last = null;
setInterval(() => {
  let value = null;
  try { value = reading(); } catch {}
  if (value || last) window.postMessage({crosswatchFetcher:value}, location.origin);
  last = value;
}, 1000);
