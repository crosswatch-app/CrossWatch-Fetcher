# Universal Trakt Scrobbler service files

The files in `services/` are unchanged copies from [Universal Trakt Scrobbler](https://github.com/trakt-tools/universal-trakt-scrobbler), commit `7975b1fb6aae6755839b35f0d770a7015da892d5`, MIT License (see `LICENSE`).

CrossWatch Fetcher does not use the Trakt parts. Their shared base files (`@apis`, `@common`, `@models`) are replaced by the small versions in `src/uts/`.

To update: copy the same folders from a newer commit, leave out each `<service>.ts` entry file, write the new commit id here, and run the tests.
