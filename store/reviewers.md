# Notes for reviewers

## Chrome: test instructions

```
The extension needs a CrossWatch server (free, open source).
1. docker run -d -p 8787:8787 ghcr.io/cenodude/crosswatch-dev:dev-db
2. Open http://localhost:8787 and finish the first setup.
3. Open the extension, enter http://localhost:8787 and choose Connect.
4. In the tab that opens, choose Connect.
5. Choose a service you have an account for, agree, and allow access.
Without an account the extension asks you to sign in after step 5.
```

## Firefox: notes to reviewer

```
CrossWatch Fetcher sends the user's own streaming history to a CrossWatch server that the user runs. There is no server of ours.

SOURCE
The code is bundled with esbuild and not minified. The source package holds README.md with the build steps: Node.js 22, "npm ci", "npm run build". The result is dist/firefox and is identical to the uploaded add-on. Made on Windows 11 with Node.js 22.23.2 and npm 11.5.2.
Public repository: https://github.com/crosswatch-app/CrossWatch-Fetcher
The files in vendor/uts/services are unchanged copies from Universal Trakt Scrobbler (MIT), see vendor/uts/README.md for the commit.

DATA
Sent to the address the user entered, and nowhere else: titles, season and episode, time and progress of what the user watched, and the name and id of the streaming profile. This is declared as personallyIdentifyingInfo, websiteContent and websiteActivity, and shown again on the screen the user agrees to before a service is turned on.
When the user connects, the name of the browser and the operating system (for example "Firefox · Windows") goes to that same server, so the user can recognise the browser in the list there. Each request holds the version of the extension, which the server needs to know if it is too old.
Passwords are not read. Some services need the sign-in token of their own page to read the history (from the page storage, or for Crave from a cookie). It is only used for requests to that same service, kept in memory, and never sent to CrossWatch or anyone else.

SITE ACCESS
All site access is optional and asked for per site. The pattern is broad because the address of the user's own server is different for everyone, and often a local http address.

INNERHTML WARNING
The only assignment is in src/ui/patch.js. It parses the window's own markup into a detached template element. Text from outside (titles, profile names, addresses) is escaped by esc() in src/ui/views.js before it is part of that markup, and test/unit/window.test.mjs checks this. The extension pages also have the policy script-src 'self'.

TEST
1. docker run -d -p 8787:8787 ghcr.io/cenodude/crosswatch-dev:dev-db
2. Open http://localhost:8787 and finish the first setup.
3. Open the extension, enter http://localhost:8787 and choose Connect, then Connect in the tab that opens.
4. Choose a service you have an account for, agree, and allow access.

No test account is included, because the streaming services need a personal account. The connection to CrossWatch can be tested without one.
```
