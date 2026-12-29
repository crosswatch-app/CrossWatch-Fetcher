/* src/uts/shared.js */
/* CrossWatch Fetcher - Shared values for the vendored service files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {RequestError} from "./request-error.js";

export const Shared = {
  functionsToInject:{},
  errors:{
    error() {},
    log() {},
    warning() {},
    validate:error => !(error instanceof RequestError && error.isCanceled),
  },
  events:{dispatch:async () => {}},
};
