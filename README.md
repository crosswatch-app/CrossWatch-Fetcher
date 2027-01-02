<p align="center"><img src="assets/logo.svg" width="96" alt=""></p>

# CrossWatch Fetcher

A browser extension that brings your streaming history into your own [CrossWatch](https://github.com/cenodude/CrossWatch).

- **History:** reads what you have already watched, with the time you watched it.
- **Live:** shows what you play in this browser as now playing, and marks it as watched when it is done.
- **Your data stays yours:** everything goes from your browser to your own CrossWatch. There is no server of ours in between.

It needs CrossWatch v0.17.5 or newer. See the [website](https://www.crosswatch.app) and the [wiki](https://wiki.crosswatch.app).

## Services

| | Services |
|---|---|
| Tested | Netflix |
| Beta, history and live | Prime Video, HBO Max, discovery+, Viaplay, MUBI, Crave, ADN, NRK, TV 2 Play |
| Beta, history only | Crunchyroll |
| Beta, live only | Disney+, Apple TV, SkyShowtime, AMC+, Hotstar, Kijk, VRT MAX, VTM GO, GoPlay, Streamz, Go3, Tet TV+, Player.pl, Polsat Box Go, Vidio |

Beta services have not been tested with a real account yet.

## Use it at your own risk

Most streaming services do not allow automated tools and could restrict your account. The extension reads slowly, stops when a service refuses, and only reads the profile you confirmed.

CrossWatch Fetcher is not made or approved by these services.

## Install

The easiest way is the [Chrome Web Store](https://chromewebstore.google.com/detail/crosswatch-fetcher/iahamlepflhfhdfiikmemgoacmihlmap), also for Edge and Brave. For Firefox, use [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/crosswatch-fetcher/).

You can also install it from the files in [packages](packages):

- **Firefox 140 or newer:** download [crosswatch-fetcher-firefox-0.1.1.xpi](https://github.com/crosswatch-app/CrossWatch-Fetcher/raw/main/packages/crosswatch-fetcher-firefox-0.1.1.xpi). Open `about:addons`, choose the gear, then **Install Add-on From File**.
- **Chrome, Edge, Brave:** download [crosswatch-fetcher-chrome-0.1.2.zip](https://github.com/crosswatch-app/CrossWatch-Fetcher/raw/main/packages/crosswatch-fetcher-chrome-0.1.2.zip) and unpack it. Open `chrome://extensions`, turn on developer mode, choose **Load unpacked** and pick the folder. This version does not update by itself.

## Connect

1. Open the extension and enter the address of your CrossWatch.
2. A CrossWatch tab opens. Choose **Connect**. If it shows a code, first check that the extension shows the same one.
3. Choose a service, read the warning and confirm your profile.
4. In CrossWatch, make a sync pair with CrossWatch Fetcher as the source, or use **Import from provider** once. For what you are playing now, make a watcher route.

New watches are checked when the browser starts and every 6 hours while it is open.

## Report a problem

Choose **Save report** in the extension and attach the file to your [issue](https://github.com/cenodude/CrossWatch/issues). It shows the last 200 steps and the format of what each service sends: names of fields and kinds of values. It holds no titles, profile names, addresses, cookies or tokens, and nothing is sent by itself. You can open the file in a text editor and read it first.

A report from a Beta service that works is welcome too.

## Build

You need [Node.js](https://nodejs.org) 22 with the npm that comes with it. Any system works. The packages in the stores are made on Windows 11 with Node.js 22.23.2 and npm 11.5.2.

```
npm ci
npm run build
```

The result is in `dist/chrome` and `dist/firefox`. The code is bundled but not minified, and nothing is downloaded while building.

- Chrome, Edge, Brave: open `chrome://extensions`, turn on developer mode and load `dist/chrome`.
- Firefox 140 or newer: open `about:debugging`, This Firefox, and load `dist/firefox/manifest.json`.

`npm run pack` builds both and puts the store packages in `store/packages`.

## Test

```
npm test
npm run test:browser
```

The browser test uses a made-up Netflix account and a real CrossWatch from `../CrossWatch` (or `CROSSWATCH_REPO`). It needs Python with the CrossWatch requirements, and `openssl`.

## Credits

The files that read the Beta services come from [Universal Trakt Scrobbler](https://github.com/trakt-tools/universal-trakt-scrobbler) (MIT License). See `vendor/uts`.

## License

AGPL-3.0, the same as CrossWatch.
