#!/bin/bash
# Builds TerribleGigs.apk without Gradle. Needs ANDROID_HOME (platform 35, build-tools 35.0.0), a JDK and zip.
set -e; cd "$(dirname "$0")"; B="$ANDROID_HOME/build-tools/35.0.0"; J="$ANDROID_HOME/platforms/android-35/android.jar"; O="${OUT:-out}"; mkdir -p "$O/cls" "$O/stage/assets"
cp -r www/. "$O/stage/assets/"
"$B/aapt2" compile --dir android/res -o "$O/res.zip"
"$B/aapt2" link -I "$J" --manifest android/AndroidManifest.xml -o "$O/stage.apk" "$O/res.zip"
javac -nowarn --release 11 -cp "$J" -d "$O/cls" $(find android/src -name '*.java')
"$B/d8" --release --min-api 24 --lib "$J" --output "$O/stage" $(find "$O/cls" -name '*.class')
(cd "$O/stage" && zip -qr -X ../stage.apk classes.dex assets)
"$B/zipalign" -f -p 4 "$O/stage.apk" "$O/aligned.apk"
KS="${KEYSTORE:-$O/debug.keystore}"; [ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias key -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TerribleGigs" 
"$B/apksigner" sign --ks "$KS" --ks-pass pass:android --out TerribleGigs.apk "$O/aligned.apk"
"$B/apksigner" verify --print-certs TerribleGigs.apk | head -2; ls -la TerribleGigs.apk
