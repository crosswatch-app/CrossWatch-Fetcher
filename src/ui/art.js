/* src/ui/art.js */
/* CrossWatch Fetcher - Artwork from the user's own CrossWatch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {load} from "../browser.js";
import {artwork} from "../crosswatch.js";

const found = new Map();

export function createArt(loaded) {
  return (path, view = "poster") => {
    if (!path) return "";
    const key = `${view} ${path}`;
    if (!found.has(key)) {
      found.set(key, "");
      load("server").then(link => artwork(link, path, view)).then(picture => {
        found.set(key, URL.createObjectURL(picture));
        loaded();
      }).catch(() => {});
    }
    return found.get(key);
  };
}
