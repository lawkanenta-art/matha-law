#!/usr/bin/env bash
# Builds ember-and-tide.apk. Needs JDK 17+, and ANDROID_HOME with platform 35 and build-tools 35.
set -euo pipefail
cd "$(dirname "$0")"
BT=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
JAR=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
KEY=${KEYSTORE:-$PWD/signing.keystore}   # keep this file: updates must use the same key
rm -rf build && mkdir -p build/classes
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A assets -o build/base.apk build/res.zip
javac --release 11 -cp "$JAR" -d build/classes $(find src -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output build $(find build/classes -name '*.class')
(cd build && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 build/base.apk build/aligned.apk
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass embertide -alias game -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Ember and Tide"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:embertide --out ember-and-tide.apk build/aligned.apk
"$BT/apksigner" verify --verbose ember-and-tide.apk | head -4
