# Publishing step by step

## Before the first upload

1. Release CrossWatch v0.17.5 with CrossWatch Fetcher in it. Reviewers install the `latest` image, so it must be in there.
2. Make the GitHub repository `crosswatch-app/CrossWatch-Fetcher`, public, with this folder in it. The privacy policy link points to it.
3. Test live playback once with a real account.
4. Run `npm run pack`. The files are in `store/packages`.

## Chrome (Edge and Brave can install it too)

1. Go to the [developer dashboard](https://chrome.google.com/webstore/devconsole), pay the one-time fee, turn on 2-step verification and confirm a contact e-mail address. That address is shown in the store.
2. Choose **New item** and upload `crosswatch-fetcher-chrome-0.1.0.zip`.
3. Fill in **Store listing** and **Privacy** from [listing.md](listing.md).
4. Fill in **Test instructions** from [reviewers.md](reviewers.md).
5. Under **Distribution**, choose **Unlisted**.
6. Submit for review.

Only people with the link can find it. You can switch to **Public** later.

## Firefox

1. Go to the [developer hub](https://addons.mozilla.org/developers/) and sign in.
2. Choose **Submit a New Add-on**, then **On your own**.
3. Upload `crosswatch-fetcher-firefox-0.1.0.zip`.
4. When it asks for source code, answer yes and upload `crosswatch-fetcher-source-0.1.0.zip`.
5. Paste the notes from [reviewers.md](reviewers.md).
6. Download the signed file and name it `crosswatch-fetcher-firefox-0.1.0.xpi`. Add it to a GitHub release with the tag `v0.1.0`.
7. Put `store/packages/fetcher-firefox.json` in the `docs` folder of the CrossWatch repository. Firefox looks there for new versions.

## A new version

1. Raise `version` in `package.json` and run `npm run pack`.
2. Upload both packages again and repeat steps 6 and 7 for Firefox. Chrome updates by itself.
