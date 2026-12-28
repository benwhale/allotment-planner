#!/usr/bin/env bash
# Gets a machine of GitHub ready for a part of `npm run validate`: the packages, and the browser with
# the system libraries that it needs. All of that comes out of GitHub's cache (validate.yml), and is
# only fetched when it is not in there.
#   prepare-validate.sh none|chromium|webkit
set -euo pipefail
browser=$1
libraries=$HOME/browser-libraries

[[ -d node_modules ]] || npm ci --no-audit --no-fund
[[ $browser == none ]] && exit 0
npx playwright install "$browser"

if [[ -d $libraries ]]; then
  # Only their files. Installing them properly takes four times as long, for the sake of manuals and
  # menus. What the machine has got in a newer version by now stays as it is.
  shopt -s nullglob
  for file in "$libraries"/*.deb; do
    read -r name version < <(dpkg-deb --show --showformat='${Package} ${Version}\n' "$file")
    has=$(dpkg-query --show --showformat='${Version}' "$name" 2>/dev/null || true)
    if [[ -z $has ]] || dpkg --compare-versions "$has" lt "$version"; then echo "$file"; fi
  done | xargs --no-run-if-empty --max-procs 4 --replace sudo dpkg-deb --extract {} /
  sudo ldconfig
  exit 0
fi

sudo rm -f /var/lib/man-db/auto-update # it would go through all manuals
# Its servers do not always answer.
echo 'APT::Keep-Downloaded-Packages "true"; Acquire::http::Timeout "15"; Acquire::Retries "3";' |
  sudo tee /etc/apt/apt.conf.d/99validate >/dev/null
sudo apt-get clean
npx playwright install-deps "$browser"
mkdir -p "$libraries"
find /var/cache/apt/archives -maxdepth 1 -name '*.deb' -exec cp {} "$libraries" \;
