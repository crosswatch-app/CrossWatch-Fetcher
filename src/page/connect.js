/* src/page/connect.js */
/* CrossWatch Fetcher - Tells the CrossWatch page that this browser asked to connect */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const api = globalThis.browser ?? globalThis.chrome;

api.runtime.sendMessage({type:"own"}).then(own => {
  if (own) document.documentElement.dataset.fetcherRequest = new URLSearchParams(location.search).get("id");
}).catch(() => {});
