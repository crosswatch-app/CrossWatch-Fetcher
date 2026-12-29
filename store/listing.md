# Store listing

The texts to paste into the Chrome Web Store and Firefox Add-ons.

## Store page

**Title**: CrossWatch Fetcher

**Summary** (comes from the package): Brings your streaming history into your own CrossWatch.

**Description**

```
Your streaming history belongs with the rest of what you watch.

CrossWatch Fetcher picks up what you watch on streaming services and brings it into your own CrossWatch. From there it syncs to the trackers and media servers you already use.

Made for CrossWatch, the free and open source app you run yourself.
Website: https://www.crosswatch.app
Setup and help: https://wiki.crosswatch.app

WHAT IT DOES
• Reads what you have already watched, with the time you watched it
• Shows what you play in this browser as now playing, and marks it as watched when it is done
• Works like any other provider in CrossWatch: sync it with a pair, import it once, or use it live
• Checks for new watches when the browser starts and every 6 hours

SERVICES
You choose which streaming services to turn on. Almost all of them are in Beta: they have not been tested with a real account yet and are marked as such in the extension. For some, only live playback or only history is available.

WHAT IT SENDS
The titles you watch on the services you turn on, when and how far you watched them, and the name of your profile. This goes from your browser to your own CrossWatch and nowhere else. The makers of CrossWatch receive nothing. Passwords and cookies are never sent.

GOOD TO KNOW
Some streaming services do not allow automated tools and could restrict your account. The extension tells you before you turn a service on. You use this at your own risk.
CrossWatch Fetcher is not made or approved by any streaming service.
```

**Category**: Entertainment
**Language**: English
**Store icon**: `assets/icons/128.png`
**Screenshots**, in this order: `store/images/1-playing.png`, `2-connect.png`, `3-services.png`
**Small promo tile**: `store/images/promo-440x280.png`
**Homepage**: https://www.crosswatch.app
**Support**: https://github.com/cenodude/CrossWatch/issues

## Privacy tab

**Single purpose**

```
Send the user's own streaming history and playback to the CrossWatch server that the user runs.
```

**storage**

```
Remembers the address of the user's CrossWatch, the state of each service, and watches that still have to be sent when CrossWatch can't be reached.
```

**alarms**

```
Checks for new watches every 6 hours, asks the user's CrossWatch if a check was requested there, and continues reading after a pause.
```

**scripting**

```
Reads the player and the watch history on the streaming sites the user turned on, and reads the approval on the connect page of the user's own CrossWatch. All scripts are part of the package.
```

**activeTab**

```
Fills in the address when the user opens the extension while their CrossWatch is open in the current tab.
```

**Host permissions**

```
No site access is given at installation. Access is optional and asked for one site at a time: for a streaming service when the user turns it on, and for the user's own CrossWatch when they connect. The pattern has to be broad because every user runs CrossWatch on a different address, often a local one such as http://192.168.1.10:8787. Access to a streaming service is given back when the user turns it off.
```

**Remote code**: No, I am not using remote code.

**What user data do you plan to collect?** Tick these:

| Tick | Why |
|---|---|
| Personally identifiable information | The name and id of the streaming profile go to the user's own CrossWatch |
| Authentication information | Some Beta services need the sign-in token of their own page to read the history. It is kept in memory and only used with that service |
| Web history | The titles watched, with the time |
| User activity | What is playing and how far |
| Website content | The titles on the watch history pages |

Leave the others empty: health, financial and payment information, personal communications, location.

Tick all three statements below it: data is not sold, not used for something else, and not used to judge someone's credit.

**Privacy policy**: https://github.com/crosswatch-app/CrossWatch-Fetcher/blob/main/PRIVACY.md
