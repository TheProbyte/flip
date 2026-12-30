#!/usr/bin/env bash
# Turns a signed APK into the two files a release needs: flip.apk and update.json.
# Usage: scripts/package-release.sh path/to/app-release.apk out-dir [releases-base-url]
set -euo pipefail
apk=$1 out=$2 base=${3:-https://github.com/TheProbyte/flip/releases}
root=$(cd "$(dirname "$0")/.." && pwd)
get() { sed -n "s/^$1=//p" "$root/version.properties"; }

mkdir -p "$out"
cp "$apk" "$out/flip.apk"
jq -n \
  --argjson code "$(get versionCode)" --arg name "$(get versionName)" \
  --arg url "$base/download/v$(get versionName)/flip.apk" \
  --arg sha "$(sha256sum "$out/flip.apk" | cut -d' ' -f1)" \
  --argjson size "$(stat -c %s "$out/flip.apk")" \
  --rawfile notes "$root/release-notes.txt" \
  '{versionCode: $code, versionName: $name, url: $url, sha256: $sha, size: $size,
    notes: ($notes | split("\n") | map(select(length > 0)))}' > "$out/update.json"
