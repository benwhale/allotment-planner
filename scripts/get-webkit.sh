#!/usr/bin/env bash
# Gets the WebKit that the iPhone tests run in, for a cloud sandbox that comes with Chromium only.
# It is taken out of Playwright's container image, and put where Playwright looks for its browsers.
# Needs root, for the system packages. `npm run validate` runs this by itself. A laptop has no use for
# it: `npx playwright install webkit` does the same there.
set -euo pipefail
cd "$(dirname "$0")/.."

core=node_modules/playwright-core
version=$(node -p "JSON.parse(fs.readFileSync('$core/package.json')).version")
revision=$(node -p "JSON.parse(fs.readFileSync('$core/browsers.json')).browsers.find((b) => b.name === 'webkit').revision")
release=$(. /etc/os-release && echo "$VERSION_CODENAME")
folder=${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}
name=webkit-$revision

if [[ -x $folder/$name/pw_run.sh ]]; then
  echo "WebKit $revision is here already."
  exit 0
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
image=https://mcr.microsoft.com/v2/playwright
curl -fsSL -H 'Accept: application/vnd.oci.image.manifest.v1+json' \
  "$image/manifests/v$version-$release-amd64" -o "$work/manifest.json"
# Each browser has a layer of its own, and WebKit's is the last.
layer=$(node -p "JSON.parse(fs.readFileSync('$work/manifest.json')).layers.at(-1).digest")
curl -fsSL "$image/blobs/$layer" -o "$work/layer.tgz"
echo "${layer#sha256:}  $work/layer.tgz" | sha256sum --check --quiet
tar -xzf "$work/layer.tgz" -C "$work" "ms-playwright/$name"

"$work/ms-playwright/$name/minibrowser-wpe/install-dependencies.sh" --autoinstall
mkdir -p "$folder"
mv "$work/ms-playwright/$name" "$folder/$name"
echo "WebKit $revision is ready: npx playwright test --project=iPhone --trace off"
