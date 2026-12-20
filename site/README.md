# SlothTama landing page

Run `node tools/build-site.cjs` to build the static site and the browser demo into `build/site`. Serve that directory over HTTP. For a local check, run `python3 -m http.server --bind 127.0.0.1 --directory build/site 8000` and open `http://127.0.0.1:8000/`.

The stock manifest keeps desktop downloads unavailable. After owner approval, make a separate JSON file using `downloads.json` as the schema. Give it the approved version plus HTTPS URLs for the published installer, DMG, and AppImage. Leave unavailable targets as null. Run `node tools/build-site.cjs build/site /path/to/approved-downloads.json`. The build never queries releases, guesses artifacts, or publishes files.

`screenshots/hanging.png` and `screenshots/wardrobe.png` are product captures of the app's browser demo. They were copied from local QA captures named `branch.png` and `ground.png`, with a temporary demo profile and no user data. The hero crops the first capture in CSS. The second capture displays in full. See the release checklist and notices before deploying.
