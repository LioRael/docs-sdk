#!/usr/bin/env bash
# Run from the repository root after building packages. The destination must be new.
set -euo pipefail
output=${1:?Usage: bash tests/agent-evals/prepare.sh /absolute/new/path}
[[ "$output" == /* && ! -e "$output" ]]
mkdir -p "$output/packs" "$output/current" "$output/old"
npm pack --silent --pack-destination "$output/packs" ./packages/{create,core,cli,node,reader,linker,site,site-solid,web,solid,typescript,openapi}
npm install --prefix "$output/current" --no-audit --no-fund "$output"/packs/*.tgz
npm install --prefix "$output/old" --no-audit --no-fund @docs-sdk-dev/site@0.2.0
