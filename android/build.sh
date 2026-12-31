#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${BT:?Android build-tools directory}" "${PLATFORM:?android.jar}" "${STORE:?private keystore}" "${MILI_PASS:?password}" "${APK:?output path}"
o=$(mktemp -d)
trap 'rm -rf "$o"' EXIT
mkdir "$o/classes" "$o/dex"
python3 prepare.py "$o/assets"
"$BT/aapt2" compile --dir res -o "$o/res.zip"
"$BT/aapt2" link -I "$PLATFORM" --manifest AndroidManifest.xml -A "$o/assets" -o "$o/base.apk" "$o/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -bootclasspath "$PLATFORM:$BT/core-lambda-stubs.jar" -d "$o/classes" src/*.java
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output "$o/dex" $(find "$o/classes" -name '*.class')
(cd "$o/dex" && zip -q -0 ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$o/base.apk" "$o/aligned.apk"
"$BT/apksigner" sign --ks "$STORE" --ks-pass env:MILI_PASS --out "$APK" "$o/aligned.apk"
"$BT/apksigner" verify --verbose "$APK"
"$BT/aapt" dump badging "$APK" | head -10
