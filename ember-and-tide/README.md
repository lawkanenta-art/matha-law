# Ember & Tide

An original, offline card game for Android 8 and later. Match elements, answer Surges, and be first to empty your hand.

- `assets/`: rules (`engine.js`), artwork (`art.js`) and interface (`game.js`)
- `node test/engine.test.js`: rule checks and 6,000 simulated rounds
- `./build.sh`: builds and signs `ember-and-tide.apk`

Keep `signing.keystore` (made on first build, not committed). Android only installs an update signed with the same key.
