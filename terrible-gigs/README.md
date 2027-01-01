# Terrible Gigs

A first-person 3D horror comedy for Android. Dot takes three night jobs from an app called GigGhoul: babysitting Gerald (six years old, eight feet tall), guarding an office from Kevin in HR, and delivering a pizza to Brenda in room four. Each job is a short story with its own map, monster and ending.

Install: copy `TerribleGigs.apk` to a phone (Android 7+, landscape), open it, and allow installing from that source.

Controls: left thumb walks, right side looks, buttons for torch, crouch, run and dropping a banana peel. Monsters slip on peels, and boomboxes make them dance. On a keyboard: WASD, mouse, E, Q (banana), F, C, Shift, Esc.

Graphics: the game starts in Phone mode (`src/lite.js`): merged meshes, a lighter monster, simple lighting, no shadows, and a resolution that adjusts itself to hold 60 fps. Medium and High in Settings bring the heavier look back.

Build: `npm install && bash build.sh && ANDROID_HOME=... bash apk.sh`. Tests (need Playwright): `node tests/bot.cjs 0 run 1` plays a job (0 to 2; god, run or walk; seed), `node tests/reach.cjs` checks the maps, `node tests/touch.cjs` checks touch and pause.

Voices are AI-generated with Fish Audio. See CREDITS.md.
