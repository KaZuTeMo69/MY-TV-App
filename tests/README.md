# Watchlog tests

Automated checks that open the app in a hidden Chrome window and click through it. They are **not part of the app**: GitHub Pages serves this folder, but the app never loads it.

The tests fake TMDB, TVmaze, images and fonts, so they need no internet and no API key. Your real library is never touched, because each run uses a fresh, empty browser profile.

## Run them

You need [Node.js](https://nodejs.org) 18 or newer and Playwright. Install Playwright once, from the repo folder:

```
npm install --no-save playwright
npx playwright install chromium
```

Then run:

```
node tests/run-all.js        # everything (about 1–2 minutes)
node tests/security.js       # just one file
```

Each check prints ✓ or ✗. The last line gives the total.

## What each file covers

| File | Checks |
|---|---|
| `security.js` | Crafted links and hostile backup files can't run code. The Content-Security-Policy blocks other sites and doesn't break any screen. |
| `logic.js` | Progress counts, re-adding a show, TV Time zip import ids (incl. Arabic titles), ratings per title, Mark next, pull-to-refresh vs sideways swipes, owned titles opening your own page. |
| `ops.js` | Typing isn't interrupted by background updates, failed saves are reported, TMDB key check, the app opens on a slow or offline connection. |
| `regression.js` | Earlier features: every screen, watch links per region, season marking, rewatch/undo, import merge/replace, export, stats, backup reminder, update banner, pull-to-refresh. |
| `collections.js` | Release order, watched / in My List / not added, progress, universes, Sagas list, "Continue the saga", no-key mode, reload, no render loops. |
| `related.js` | Related row under the cast on show, movie and preview pages: links, ✓ on owned titles, fallback, no key, failures. |

`lib.js` holds the shared helpers: a small local web server, the fake services and the ✓/✗ reporter.
