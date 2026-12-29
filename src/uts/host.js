/* src/uts/host.js */
/* CrossWatch Fetcher - What the vendored service files need from the background or the page */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
let host = null;

export const useHost = value => { host = value; };
export const getHost = () => {
  if (!host) throw new Error("No host for the service files");
  return host;
};
