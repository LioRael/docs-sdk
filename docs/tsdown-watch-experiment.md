# tsdown package and watch experiment

For the adopted configuration, see [Package build and watch](package-build.md). These measurements describe the earlier experiment.

The candidate uses tsdown 0.23.8 for package JavaScript and TypeScript 7.0.2 project references for declarations. The established build remained the default during this experiment. The candidate packages pass the exercised shipping checks. Its watcher gives substantially earlier JavaScript feedback for existing files, but it intermittently misses a newly created package source file.

## Existing-file edits

The baseline is `0a13e95a`. Both worktrees used Node 22.23.5 on the same Apple Silicon Mac. Each row reports six edits in milliseconds as median (minimum–maximum). The baseline runs `node scripts/build-packages.mjs` immediately after saving. The candidate keeps one tsdown watch process alive. The Node consumer imports the real package entry in a fresh process after each edit to check the updated behavior.

| Edit and output                         |           Current command |              tsdown watch |
| --------------------------------------- | ------------------------: | ------------------------: |
| Reader function body, JavaScript        |       194.8 (179.9–313.8) |          74.1 (43.3–85.1) |
| Reader public export, JavaScript        | 2,386.3 (2,334.9–2,412.1) |          34.8 (18.8–47.5) |
| Reader public export, declaration       | 2,386.3 (2,335.0–2,412.2) |   2,001.0 (238.4–3,475.7) |
| Solid public export, SSR JavaScript     | 1,420.1 (1,407.7–1,496.2) |          54.4 (50.1–85.1) |
| Solid public export, browser JavaScript | 1,420.1 (1,407.7–1,496.2) |          48.0 (43.5–85.1) |
| Solid public export, shared declaration | 1,420.2 (1,407.8–1,496.3) | 1,027.8 (1,013.7–1,319.5) |

Timing starts at the write and ends when the updated artifact is available. The baseline time includes command completion. The browser column measures artifact availability. The installed-host browser suites separately test hydration and Vite content HMR.

The Reader body edit changes the return value for a probe input to `mediaUrl`. The declaration bytes stay identical. The public-export edits add a changing string literal to the Reader content-schema and Solid document entries, so both emitted JavaScript and the shared declaration must update.

## Watch behavior

- Native TypeScript 7.0.2 `tsc -b --watch` reported ready but missed a Reader edit in the baseline worktree within 25 seconds on this Mac. The candidate uses a Rolldown write hook to drive a serialized declaration emit instead. A related TypeScript issue reports the same symptom. [TypeScript issue #63867](https://github.com/microsoft/TypeScript/issues/63867)
- During an invalid edit the candidate emits JavaScript, reports TS2322, and retains the prior valid declaration. Correcting the edit updates both outputs without restarting the watcher. The prototype invalidates the edited package's build info to force the declaration compiler to revisit fast edits made during another emit.
- Newly created source files were detected in one lifecycle probe and missed in another after 20 seconds. A clean build discovers the files. An earlier deletion probe found an orphan declaration after JavaScript was removed. After adding declaration cleanup, deleting a source that already existed at watcher startup removed both its JavaScript and declaration. The inconsistent creation case still prevents a default switch.
- The tsdown integrated `tsgo` declaration generator rejected the pinned TypeScript 7.0.2 alias in a focused Reader build. The fallback for this candidate keeps the supported project-graph CLI. tsdown 0.23.8 also declares Node 22.18+ on the Node 22 line, above the current workspace minimum of 22.12. [tsdown watch mode](https://tsdown.dev/options/watch-mode), [declaration options](https://tsdown.dev/reference/api/Interface.DtsOptions)

## Shipping checks

- The Core, React and Solid pack manifests include the generated Rolldown helper directory. Their public export maps continue to select the existing runtime and declaration paths.
- Solid's browser entries share the runtime and context modules with the other package entries. The SSR and browser maps both resolve the function identifier to the exact original TSX line and column.
- All 14 packages packed locally. The standalone Reader consumer measured 7,839 gzip bytes against the existing 8,192-byte limit. The ordinary pack suite passed, including installed declarations, CLI scaffolding, and standalone Site builds.
- Independent npm installs exercised the Solid, React and Next applications with Chromium. Installed Solid and React Vite fixtures passed with npm, pnpm and Bun, including content HMR. The official Site build and documentation coverage checks also passed.

## Reproduction

Check out the historical experiment revision `3e7fd728` in an isolated worktree and run `bun install --frozen-lockfile` there. `bun run build:packages:tsdown` starts a clean candidate emit. `bun run watch:packages:tsdown` starts the existing-file watch workflow. Run pack and installed-host scripts directly against candidate output, because that revision’s default package script selects the TypeScript builder.

```sh
node --import tsx --test tests/package-boundaries.test.ts
node scripts/pack-release.mjs .docs-sdk/tsdown-watch/release
node --import tsx scripts/test-pack.ts
DOCS_FRAMEWORK_BROWSER=1 node --import tsx scripts/test-framework-pack.ts
DOCS_PACK_INSTALLER=npm node --import tsx scripts/test-vite-pack.ts
DOCS_PACK_INSTALLER=pnpm node --import tsx scripts/test-vite-pack.ts
DOCS_PACK_INSTALLER=bun node --import tsx scripts/test-vite-pack.ts
```

A switch of the default should require reliable create/delete behavior in watch mode and an explicit choice about the workspace's Node minimum.
