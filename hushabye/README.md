# Hushabye

A first-person 3D story horror game for Android. Mae returns to the toy factory where her brother vanished twelve years ago. Two endings, four hidden tapes.

Install: copy `Hushabye.apk` to a phone (Android 7+, landscape), open it, and allow installing from that source.

Controls: left thumb walks, right side looks, buttons for torch, crouch and run. On a keyboard: WASD, mouse, E, F, C, Shift, Esc.

Build: `npm install && bash build.sh && ANDROID_HOME=... bash apk.sh`. Tests: `node tests/bot.cjs 0 run1 good` plays the whole story (needs Playwright); `node tests/touch.cjs` checks touch, pause and saving.

`tools/` holds the sculpting scripts for the creature and hands, and the voice script. Voices are AI-generated with Fish Audio. See CREDITS.md.
