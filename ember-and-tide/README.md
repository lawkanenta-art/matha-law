# Ember & Tide

An original card game for Android 8 and later. Match elements, answer Surges, and be first to empty your hand.

- `assets/`: rules (`engine.js`), artwork (`art.js`) and interface (`game.js`)
- `assets/net.js`: online tables through public MQTT relays. Messages are encrypted with the table code, and the host's phone runs the rules
- `node test/engine.test.js`: rule checks and 6,000 simulated rounds
- `./build.sh`: builds and signs `ember-and-tide.apk`

Keep `signing.keystore` (made on first build, not committed). Android only installs an update signed with the same key.
