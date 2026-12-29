/* src/uts/request-error.js */
/* CrossWatch Fetcher - Failed request of a vendored service file */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
export class RequestError extends Error {
  constructor(options = {}) {
    super(JSON.stringify(options));
    this.request = options.request;
    this.status = options.status;
    this.text = options.text;
    this.isCanceled = options.isCanceled;
    this.extra = options.extra;
  }
}
