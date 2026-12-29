/* src/uts/utils.js */
/* CrossWatch Fetcher - Date and text helpers for the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
export const Utils = {
  unix(value) {
    if (value === undefined) return Math.trunc(Date.now() / 1000);
    if (typeof value === "number") return Math.trunc(value >= 1e10 ? value / 1000 : value);
    return Math.trunc(new Date(value).getTime() / 1000);
  },
  replace:(text, values, pattern = /\{(?<placeholder>.+?)}/g) => text.replace(pattern, (_, key) => values[key]),
};
