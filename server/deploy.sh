#!/usr/bin/env bash
# Puts the sync service on Cloudflare. Makes the project and its database the first time.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Run by .github/workflows/sync.yml.
set -euo pipefail
cd "$(dirname "$0")"
name=allotment-planner-sync

log=$(mktemp)
# The log of a public repository is public, and wrangler names the owner's account in it, above all
# when something is wrong. So only the numbers of Cloudflare's errors are shown.
wrangler() {
  echo "wrangler $1 $2"
  if ! npx --yes wrangler@4.177.0 "$@" >"$log" 2>&1; then
    echo "That failed. $(grep -oE 'code: [0-9]+' "$log" | sort -u | tr '\n' ' ')"
    return 1
  fi
}
# Prints nothing while there is no database.
database_id() {
  npx --yes wrangler@4.177.0 d1 list --json 2>/dev/null |
    node -e 'let all = []; try { all = JSON.parse(require("fs").readFileSync(0, "utf8")) } catch {}
      console.log(all.find((d) => d.name === process.argv[1])?.uuid ?? "")' "$name"
}
has_project() {
  npx --yes wrangler@4.177.0 pages project list --json 2>/dev/null |
    node -e 'let all = []; try { all = JSON.parse(require("fs").readFileSync(0, "utf8")) } catch {}
      process.exit(all.some((p) => Object.values(p).includes(process.argv[1])) ? 0 : 1)' "$name"
}

id=$(database_id || true)
if [ -z "$id" ]; then
  wrangler d1 create "$name" --jurisdiction eu
  id=$(database_id)
fi
[ -n "$id" ] || { echo "There is no database"; exit 1; }
sed -i "s/DATABASE_ID/$id/" wrangler.toml
has_project || wrangler pages project create "$name" --production-branch main

# A bucket for the photos of this app alone.
npx --yes wrangler@4.177.0 r2 bucket info allotment-planner-photos --jurisdiction eu >/dev/null 2>&1 ||
  wrangler r2 bucket create allotment-planner-photos --jurisdiction eu ||
  grep -qE 'code: 10004|already exists' "$log"

wrangler d1 execute "$name" --remote --yes --file schema.sql
if [ "${RESET:-}" = true ]; then
  wrangler d1 execute "$name" --remote --yes --command 'DELETE FROM records; DELETE FROM photos; DELETE FROM photo_totals; DELETE FROM spaces'
fi
wrangler pages deploy --branch main --commit-dirty=true
grep -oE 'https://[a-z0-9.-]+\.pages\.dev' "$log" | sort -u
