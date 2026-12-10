#!/usr/bin/env bash
set -euo pipefail

# Only the merge commit's complete diff can opt a PR into reduced verification.
# Missing/empty diffs, non-PR runs and unknown paths retain their full checks.
site_only=false
prose_only=false
watch_inputs=true
installers='["npm","pnpm","bun"]'

if [[ "${1:-}" == pull_request ]]; then
  paths=$(mktemp)
  trap 'rm -f "$paths"' EXIT
  if git diff --no-renames --name-only -z HEAD^1 HEAD > "$paths" && [[ -s "$paths" ]]; then
    site_only=true
    prose_only=true
    watch_inputs=false
    installers='["npm"]'
    while IFS= read -r -d '' path; do
      case "$path" in
        */package.json|*/bun.lock|*/bun.lockb|*/package-lock.json|*/pnpm-lock.yaml|*/yarn.lock|*/.[^/]*)
          site_only=false; prose_only=false ;;
        apps/web/content/pages/*.md) ;;
        tests/official-*.spec.ts) prose_only=false ;;
        apps/web/content/*|apps/web/public/*|apps/web/site/*|apps/web/docs.config.ts|apps/web/docs.derivations.json)
          prose_only=false ;;
        *) site_only=false; prose_only=false ;;
      esac

      case "$path" in
        .github/*|scripts/*|packages/node/*|packages/site/*|packages/next/*|packages/vite/*|packages/astro/*|packages/core/*|tests/watch-inputs*|tests/fixtures/*)
          watch_inputs=true ;;
        */package.json|package.json|*/.[^/]*|*lock|*lockb|*lock.json|*lock.yaml|*.toml|*tsconfig*.json)
          watch_inputs=true ;;
      esac
      case "$path" in
        .github/*|scripts/*|examples/*|packages/create/*|packages/cli/*|packages/node/*|packages/site/*|packages/next/*|packages/vite/*|packages/astro/*)
          installers='["npm","pnpm","bun"]' ;;
        */package.json|package.json|*/.[^/]*|*lock|*lockb|*lock.json|*lock.yaml|*.toml|*tsconfig*.json|tsdown.config.ts)
          installers='["npm","pnpm","bun"]' ;;
        packages/*|apps/web/*|tests/*) ;;
        *) installers='["npm","pnpm","bun"]'; watch_inputs=true ;;
      esac
    done < "$paths"
  fi
fi

printf 'site-only=%s\nprose-only=%s\nwatch-inputs=%s\ninstallers=%s\n' \
  "$site_only" "$prose_only" "$watch_inputs" "$installers"
