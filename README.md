# Flip

A one-thumb trampoline game about tucking, twisting and floating. The plan is in [PLAN.md](PLAN.md).

**Get it:** open [the latest release](https://github.com/TheProbyte/flip/releases/latest) on an Android phone (8.0 or newer), download `flip.apk` and open it. After that, use **Settings > Check for updates** in the game.

## Work on it

```
cd game
npm ci
npm run dev        # play in a browser: Space holds, arrow keys swipe
npm test
npx vite-node tests/feel.report.ts   # how often a simulated player lands each trick
```

Build the app (needs Java 17+ and the Android SDK): `npm run build` in `game`, then `./gradlew assembleDebug` in `android`.

| Where | What |
|---|---|
| `game/src/sim/tuning.ts` | Every number that shapes the feel |
| `game/src/sim/` | The physics and rules, with no drawing |
| `game/src/render/` | The art; reads the physics, never changes it |
| `android/` | The app around the game, and the updater |

## Release a version

1. Raise both numbers in `version.properties` and rewrite `release-notes.txt`.
2. Merge to `main`. The Release workflow tests, signs and publishes it, and every installed copy can see it.

This needs two repository secrets (Settings > Secrets and variables > Actions): `FLIP_KEYSTORE_BASE64` and `FLIP_KEYSTORE_PASSWORD`. **Keep a backup of the key.** Without it, no installed copy can ever be updated again.
