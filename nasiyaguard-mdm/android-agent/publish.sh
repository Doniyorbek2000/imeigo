#!/usr/bin/env bash
# Builds the agent and writes build/publish/agent.apk + agent.json. Copy both into the server's ANDROID_AGENT_DIR:
# new phones install it from the setup QR, phones already in use update themselves.
# Raise versionCode in app/build.gradle.kts first. "./publish.sh debug" makes a build for a local test server.
set -euo pipefail
cd "$(dirname "$0")"
variant="${1:-release}"
unset ANDROID_SDK_ROOT
export ANDROID_HOME="${ANDROID_HOME:-${LOCALAPPDATA:-$HOME}/Android/Sdk}"

if [ "$variant" = release ] && [ ! -f keystore.properties ]; then
  echo "keystore.properties is missing: see README, 'Imzolash'" >&2
  exit 1
fi
./gradlew "assemble${variant^}" --build-cache --console=plain -q

from="app/build/outputs/apk/$variant"
out="build/publish"
mkdir -p "$out"
cp "$from/app-$variant.apk" "$out/agent.apk"
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
cert=$(java -jar "$tools/lib/apksigner.jar" verify --print-certs "$out/agent.apk" | sed -n 's/^.*certificate SHA-256 digest: //p' | head -1)
[ ${#cert} = 64 ] || { echo "No signing certificate in the APK" >&2; exit 1; }
node -e '
  const [meta, cert, out] = process.argv.slice(1);
  const { versionCode, versionName } = JSON.parse(require("fs").readFileSync(meta, "utf8")).elements[0];
  const release = { versionCode, versionName, signatureChecksum: Buffer.from(cert, "hex").toString("base64url") };
  require("fs").writeFileSync(out, JSON.stringify(release, null, 2) + "\n");
  console.log(release);
' "$from/output-metadata.json" "$cert" "$out/agent.json"
