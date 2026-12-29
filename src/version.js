/* src/version.js */
/* CrossWatch Fetcher - Version of the extension */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
export const VERSION = (globalThis.browser ?? globalThis.chrome)?.runtime.getManifest().version ?? "0.0.0";
