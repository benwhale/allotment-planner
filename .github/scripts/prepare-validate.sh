#!/usr/bin/env bash
# Gets a machine of GitHub ready for a part of `npm run validate`: the packages, and the browser with
# the system libraries that it needs. All of that comes out of GitHub's cache when nothing has changed
# (validate.yml), and is only fetched when it is not there.
#   prepare-validate.sh none|chromium|webkit
set -euo pipefail
browser=$1
libraries=$HOME/browser-libraries
sudo rm -f /var/lib/man-db/auto-update # it would go through all manuals after every package

[[ -d node_modules ]] || npm ci --no-audit --no-fund
[[ $browser == none ]] && exit 0
npx playwright install "$browser"

if compgen -G "$libraries/*.deb" >/dev/null &&
  sudo dpkg --install --skip-same-version --refuse-downgrade "$libraries"/*.deb >/dev/null; then
  exit 0
fi
# Its servers do not always answer.
echo 'APT::Keep-Downloaded-Packages "true"; Acquire::http::Timeout "15"; Acquire::Retries "3";' |
  sudo tee /etc/apt/apt.conf.d/99validate >/dev/null
sudo apt-get clean
npx playwright install-deps "$browser"
mkdir -p "$libraries"
cp /var/cache/apt/archives/*.deb "$libraries/" 2>/dev/null || true
