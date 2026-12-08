# ChessMed Puzzles

Offline chess puzzles with a rating. No account, no ads, no premium.
Package ID: `com.chessmed.puzzles`

Privacy policy: https://gtated.github.io/chessmed-puzzles/privacy.html

## 1. Add the puzzles
Run `pip install zstandard` and `python build_puzzles.py` (it downloads the Lichess puzzle database),
then copy everything inside the `puzzles` folder it makes into `public\puzzles\`
(index.json, mixed.json and one file per category).

## 2. Try it in the browser
```
npm install
npm run dev
```
Open the link it prints (http://localhost:5173). Press F12 and switch to phone view to see it like a phone.

## 3. Make the Android app
```
npm run build
npx cap add android
npx cap sync android
npx cap open android
```
Android Studio opens. Press Run to test on a phone, or use
Build > Generate Signed App Bundle to make the .aab for Google Play.

`npx cap add android` is only needed the first time. After changing code later:
```
npm run build
npx cap sync android
```

## License
Chessground is GPL-3.0, so this app is GPL-3.0 too: publish the source code
(for example on GitHub). Puzzles: Lichess open database (CC0).
