# Publishing step by step

## Before the first upload

1. Release CrossWatch v0.17.5 with CrossWatch Fetcher in it. Reviewers install the `latest` image, so it must be in there.
2. Make the GitHub repository `crosswatch-app/CrossWatch-Fetcher`, public, with this folder in it. The privacy policy link points to it.
3. Test live playback once with a real account.
4. Run `npm run pack`. The files are in `store/packages`.

## Chrome (Edge and Brave can install it too)

1. Go to the [developer dashboard](https://chrome.google.com/webstore/devconsole), pay the one-time fee, turn on 2-step verification and confirm a contact e-mail address. That address is shown in the store.
2. Choose **New item** and upload the Chrome package.
3. Fill in **Store listing** and **Privacy** from [listing.md](listing.md).
4. Fill in **Test instructions** from [reviewers.md](reviewers.md).
5. Under **Distribution**, choose **Unlisted**.
6. Submit for review.

Only people with the link can find it. You can switch to **Public** later.

## Firefox

1. Go to the [developer hub](https://addons.mozilla.org/developers/), open **CrossWatch Fetcher** and choose **Upload New Version**.
2. Mozilla fills in **On your own** by itself. Choose **Change** first and then **On this site**. Versions 0.1.0 and 0.1.1 were signed for our own use only, so the store starts at 0.1.2.
3. Upload the Firefox package for desktop Firefox only.
4. Fill in the details from [listing.md](listing.md) and the notes from [reviewers.md](reviewers.md). The category is Photos, Music & Videos and the license is AGPL 3.0.
5. Answer yes to the question about source code and upload the source package.
6. Add the version notes, the icon, the images and the homepage on the product page.

## A new version

1. Raise `version` in `package.json` and `package-lock.json` and run `npm run pack`.
2. Upload the packages to both stores. Both browsers update by themselves.
