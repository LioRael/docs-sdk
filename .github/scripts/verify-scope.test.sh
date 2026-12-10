#!/usr/bin/env bash
set -euo pipefail

classifier="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/verify-scope.sh"
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
cd "$repo"
git -c init.defaultBranch=main init -q
git config user.email ci-fixture@example.test
git config user.name 'CI fixture'
git -c commit.gpgsign=false commit -q --allow-empty -m base
base=$(git rev-parse HEAD)

full='["npm","pnpm","bun"]'
npm='["npm"]'
check() {
  local event="$1" site="$2" prose="$3" watch="$4" installers="$5"
  local expected actual
  expected=$(printf 'site-only=%s\nprose-only=%s\nwatch-inputs=%s\ninstallers=%s\n' "$site" "$prose" "$watch" "$installers")
  actual=$(bash "$classifier" "$event" 2>/dev/null)
  if [[ "$expected" != "$actual" ]]; then
    printf 'Expected:\n%s\nGot:\n%s\n' "$expected" "$actual" >&2
    return 1
  fi
}
fixture() {
  git reset -q --hard "$base"
  local path
  for path in "$@"; do
    mkdir -p "$(dirname "$path")"
    printf 'fixture\n' > "$path"
    git add -- "$path"
  done
  git -c commit.gpgsign=false commit -q --allow-empty -m changes
}

# Missing history, empty diffs and manual/default-branch verification stay full.
check pull_request false false true "$full"
fixture
check pull_request false false true "$full"
fixture 'apps/web/content/pages/guide with spaces.md'
check pull_request true true false "$npm"
check push false false true "$full"
check workflow_dispatch false false true "$full"
fixture 'apps/web/content/pages/interactive.mdx'
check pull_request true false false "$npm"
fixture apps/web/content/pages/guide.md apps/web/site/theme.tsx
check pull_request true false false "$npm"
fixture apps/web/content/pages/framework/components/component-reference.css tests/official-navigation.spec.ts
check pull_request true false false "$npm"
fixture apps/web/content/pages/guide.md tests/theme.spec.ts
check pull_request false false false "$npm"
fixture apps/web/content/pages/guide.md packages/typescript/src/presets.ts
check pull_request false false false "$npm"
fixture packages/core/src/source.ts
check pull_request false false true "$npm"
fixture packages/typescript/package.json
check pull_request false false true "$full"
fixture apps/web/content/pages/guide.md bun.lock
check pull_request false false true "$full"
fixture scripts/test-astro-pack.ts
check pull_request false false true "$full"
fixture examples/astro/src/components/reading.tsx
check pull_request false false false "$full"
fixture packages/site/src/site-server.ts
check pull_request false false true "$full"
fixture .github/workflows/ci.yml apps/web/content/pages/guide.md
check pull_request false false true "$full"
fixture docs.config.ts
check pull_request false false true "$full"
fixture apps/web/content/.gitignore
check pull_request false false true "$full"
fixture tests/watch-inputs.test.ts
check pull_request false false true "$npm"
fixture packages/react/src/page.tsx
base=$(git rev-parse HEAD)
mkdir -p apps/web/content/pages
git mv packages/react/src/page.tsx apps/web/content/pages/page.md
git -c commit.gpgsign=false commit -q -m rename
check pull_request false false false "$npm"
printf 'Verification scope fixtures passed.\n'
