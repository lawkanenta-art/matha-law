#!/usr/bin/env bash
# Builds orbi.apk without Gradle. Usage: SDK_TOOLS=<build-tools dir> ANDROID_JAR=<android.jar> ./build.sh [https://your-link]
# With a link, the app opens it directly; without one, it asks on first start.
set -euo pipefail
cd "$(dirname "$0")"
: "${SDK_TOOLS:?}" "${ANDROID_JAR:?}"
link=${1:-}
if [[ -n $link && ! $link =~ ^https://[A-Za-z0-9./_-]+$ ]]; then echo "The link must be a plain https:// address" >&2; exit 1; fi
key=${KEYSTORE:-orbi.keystore}
rm -rf build && mkdir -p build/classes
cp -r res build/res
sed -i "s|<string name=\"server_url\"></string>|<string name=\"server_url\">$link</string>|" build/res/values/strings.xml
"$SDK_TOOLS/aapt2" compile --dir build/res -o build/res.zip
"$SDK_TOOLS/aapt2" link build/res.zip -I "$ANDROID_JAR" --manifest AndroidManifest.xml --java build/gen \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "${VERSION:-1}" --version-name "1.${VERSION:-1}" -o build/base.apk
javac -nowarn --release 11 -cp "$ANDROID_JAR" -d build/classes $(find src build/gen -name '*.java')
"$SDK_TOOLS/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output build $(find build/classes -name '*.class')
(cd build && zip -q base.apk classes.dex)
"$SDK_TOOLS/zipalign" -f 4 build/base.apk build/aligned.apk
# Updates install over the old app only if signed with the same key, so keep this file. Never commit it.
[[ -f $key ]] || keytool -genkeypair -keystore "$key" -storepass android -alias orbi -keyalg RSA -keysize 3072 -validity 10000 -dname CN=Orbi
"$SDK_TOOLS/apksigner" sign --ks "$key" --ks-pass pass:android --out orbi.apk build/aligned.apk
echo "Built $PWD/orbi.apk"
