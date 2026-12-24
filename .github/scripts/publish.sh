#!/usr/bin/env bash
# Publishes to the gh-pages branch without disturbing what other jobs put there.
#   publish.sh main <dist-dir>            replace the site root, keep pr-preview/
#   publish.sh preview <pr> <dist-dir>    replace pr-preview/pr-<pr>/ only
#   publish.sh remove <pr>                delete pr-preview/pr-<pr>/
# Several jobs may publish at once, so a rejected push starts again from the new branch tip.
# Needs PAGES_REMOTE (a git URL that can push). In GitHub Actions, `main` publishes GITHUB_SHA only
# while that is the newest commit on main: a merge that came after it publishes itself.
set -euo pipefail

mode=$1
branch=gh-pages
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

apply() {
  local site=$1
  case $mode in
    main)
      find "$site" -mindepth 1 -maxdepth 1 ! -name .git ! -name pr-preview -exec rm -rf {} +
      cp -R "$2/." "$site/"
      ;;
    preview)
      [[ $2 =~ ^[0-9]+$ ]] || { echo "Bad PR number"; exit 1; }
      rm -rf "$site/pr-preview/pr-$2"
      mkdir -p "$site/pr-preview/pr-$2"
      cp -R "$3/." "$site/pr-preview/pr-$2/"
      ;;
    remove)
      [[ $2 =~ ^[0-9]+$ ]] || { echo "Bad PR number"; exit 1; }
      rm -rf "$site/pr-preview/pr-$2"
      ;;
    *) echo "Unknown mode: $mode"; exit 1 ;;
  esac
  touch "$site/.nojekyll"
}

for attempt in 1 2 3 4 5 6 7 8 9 10; do
  site="$work/try-$attempt"
  if git ls-remote --exit-code --heads "$PAGES_REMOTE" "$branch" >/dev/null; then
    git clone -q --depth 1 --branch "$branch" "$PAGES_REMOTE" "$site"
  else
    git init -q -b "$branch" "$site"
    git -C "$site" remote add origin "$PAGES_REMOTE"
  fi
  # Looked up after the copy of the branch was made: whoever publishes in between makes the push
  # below fail, and then this is looked up again.
  if [[ $mode == main && -n ${GITHUB_SHA:-} ]]; then
    newest=$(git ls-remote "$PAGES_REMOTE" refs/heads/main | cut -f1)
    if [[ $newest != "$GITHUB_SHA" ]]; then
      echo "There is a newer version than $GITHUB_SHA, so this one is not published."
      exit 0
    fi
  fi
  apply "$site" "${@:2}"
  git -C "$site" add -A
  if git -C "$site" diff --cached --quiet; then
    echo "Nothing to publish."
    exit 0
  fi
  git -C "$site" -c user.name="github-actions[bot]" \
    -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
    commit -q -m "Publish ${*:1:2} from ${GITHUB_SHA:-local}"
  if git -C "$site" push -q origin "$branch"; then
    echo "Published."
    exit 0
  fi
  echo "Another job published first; trying again."
  sleep $((attempt + RANDOM % 5))
done
echo "Could not publish after several attempts."
exit 1
