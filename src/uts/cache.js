/* src/uts/cache.js */
/* CrossWatch Fetcher - Session values of the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {getHost} from "./host.js";

export const Cache = {
  async get() {
    const values = await getHost().load();
    return {get:key => values[key], set:(key, value) => { values[key] = value; }, values};
  },
  set:({servicesData}) => getHost().save(servicesData.values),
};
