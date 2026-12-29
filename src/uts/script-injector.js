/* src/uts/script-injector.js */
/* CrossWatch Fetcher - Page scripts of the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {getHost} from "./host.js";

export const ScriptInjector = {
  inject:(service, key, url = "", params = {}) => getHost().inject(service, key, url, params),
};
