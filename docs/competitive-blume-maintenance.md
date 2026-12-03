# Markdown maintenance with Blume and Docs SDK

The task starts with three Markdown pages about deployment and rollback. It changes the rollout threshold on one page, adds an operator handoff page, and links the handbook overview to it. Both tools receive identical Markdown bytes at both checkpoints. Each uses its conventional content directory, the default static publication and its public CLI. Blume 2.2.7 comes from the published npm package. The [official tag](https://github.com/haydenbleasel/blume/tree/682850524cd1afd697c8eea0b8d34c49a81cf012) identifies the corresponding source.

## Reproduce

Use Node 22.19 or later and Bun. Run the following from the Docs SDK checkout. The Blume installation lives outside the workspace. The benchmark uses a fresh project per product and round, with preinstalled dependencies.

```sh
bun install --frozen-lockfile
bun run check
blume_fixture=$(mktemp -d)
cp scripts/competitive/blume-maintenance.lock "$blume_fixture/bun.lock"
echo '{"name":"blume-maintenance-fixture","private":true,"type":"module","dependencies":{"blume":"2.2.7"}}' > "$blume_fixture/package.json"
(cd "$blume_fixture" && bun install --frozen-lockfile)
node scripts/competitive/blume-maintenance.mjs "$blume_fixture" /tmp/blume-maintenance-results.json 4
```

For Blume, both checkpoints execute `blume validate` and `blume build`. Docs SDK executes `docs check` and `docs build`. The harness invokes each installed CLI entry with Node and the fixture as its working directory. Each build produces HTML and per-page Markdown; the harness reads both from disk, parses rendered HTML text, verifies the handoff link in both formats, checks that the new threshold appears and that the old threshold disappeared. Defaults publish the same HTML paths under `guide/<page>/index.html`. Blume publishes Markdown at `guide/<page>.md`, and the Docs SDK manifest points to `content/guide/<page>/index.md`.

## Measurements

Four paired rounds ran sequentially on macOS arm64 with Node 26.10.0. Launch order alternated, so each product went first twice. Each row gives median wall-clock milliseconds including CLI startup. The last column uses each round's paired post-edit check and build. Installation, edits, artifact verification and earlier smoke runs are outside the timed commands.

| Product  | Initial check | Initial build | Post-edit check | Post-edit build | Post-edit check + build |
| -------- | ------------: | ------------: | --------------: | --------------: | ----------------------: |
| Blume    |         318.5 |         6,847 |           310.5 |           3,429 |                   3,735 |
| Docs SDK |         189.5 |           549 |           168.5 |             330 |                   500.5 |

Both tools completed all 16 checks and builds per product. At the two checkpoints each product supplied all 56 expected HTML and Markdown reads across four rounds (three initial pages and four edited pages). The [raw results](../scripts/competitive/blume-maintenance-results.json) include every timed command, exit status, artifact path, expected text, byte count, input fingerprint, source revision and dependency lock digest.

These timings cover a small local handbook on one machine with installed dependencies. Filesystem and package caches can stay warm between projects. Blume's validation command checks links; Docs SDK's check runs its documentation checks. Each build includes its own default renderer and auxiliary outputs. The experiment specifies observable page and link acceptance criteria, without equating the two tools' internal workloads. It measures CLI wall time; human editing time, model tokens, deployment, first network installation, richer components and large-project behavior were outside this run.
