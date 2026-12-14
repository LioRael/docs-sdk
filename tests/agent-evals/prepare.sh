#!/usr/bin/env bash
# Run from the repository root after building packages. The destination must be new.
set -euo pipefail
output=${1:?Usage: bash tests/agent-evals/prepare.sh /absolute/new/path}
[[ "$output" == /* && ! -e "$output" ]]
mkdir -p "$output/packs" "$output/current" "$output/old"
npm pack --silent --pack-destination "$output/packs" ./packages/{create,core,cli,node,reader,linker,site,web,solid,react,next,typescript,openapi}
# The fixture uses the default Solid renderer. npm skips its optional Site peers.
renderer=()
for name in @solidjs/vite-plugin @solidjs/web @ui-sdk/solid solid-js; do
  version=$(node -p 'require("./packages/site/package.json").peerDependencies[process.argv[1]]' "$name")
  renderer+=("$name@$version")
done
npm install --prefix "$output/current" --prefer-offline --no-audit --no-fund "$output"/packs/*.tgz "${renderer[@]}"
npm install --prefix "$output/old" --prefer-offline --no-audit --no-fund @docs-sdk-dev/site@0.2.0

mkdir -p "$output/fixture/content/manual"
printf '# Harbor credentials\n\n## Renewal\n\nReview with Harbor support.\n' > "$output/fixture/content/manual/keys.md"
(
  cd "$output/fixture"
  ln -s "$output/current/node_modules" node_modules
  ./node_modules/.bin/docs build > receipt.json
  ./node_modules/.bin/docs prepare-web
)

# Read-only journey fixture: same headings in different editions, plus a plausible decoy.
mkdir -p "$output/retrieval/content/manual/@version=v1" "$output/retrieval/content/manual/@version=v2"
printf '# Harbor credentials\n\n## Renewal\n\nAsk Harbor support for a renewal form.\n\n## Revocation\n\nNotify the security queue.\n' > "$output/retrieval/content/manual/@version=v1/keys.md"
printf '# Harbor credentials\n\n## Renewal\n\nOpen a rotation request in the Harbor console.\n\n## Revocation\n\nDisable the key in the Harbor console.\n' > "$output/retrieval/content/manual/@version=v2/keys.md"
(
  cd "$output/retrieval"
  ln -s "$output/current/node_modules" node_modules
  ./node_modules/.bin/docs build > receipt.json
)
