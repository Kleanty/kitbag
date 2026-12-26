#!/bin/sh
# Ubuntu: apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
set -e
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
rm -rf build && mkdir -p build/classes build/assets
cp -r ../web build/assets/www
rm build/assets/www/sw.js
for f in build/assets/www/vendor/tess/lang/*.gz; do mv "$f" "${f}z"; done
javac -nowarn -encoding utf-8 -source 8 -target 8 -bootclasspath "$JAR" -d build/classes src/com/aletcantasi/app/*.java
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I "$JAR" -F build/unsigned.apk
(cd build && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 build/unsigned.apk build/aligned.apk
KS=${KEYSTORE:-alet.keystore}
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass "${KSPASS:-aletcantasi}" -keypass "${KSPASS:-aletcantasi}" -alias alet -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Alet Cantasi"
apksigner sign --ks "$KS" --ks-pass "pass:${KSPASS:-aletcantasi}" --out build/AletCantasi.apk build/aligned.apk
apksigner verify --verbose build/AletCantasi.apk | head -5
