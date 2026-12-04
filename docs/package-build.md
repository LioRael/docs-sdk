# Package build and watch

`bun run build:packages` prepares the 14 ESM packages. Wireit checks package sources, build configuration, the lockfile and current output before running the build. It skips a fresh build and can restore matching local artifacts when output is missing or changed. CI disables the archive cache by default. [Wireit inputs and outputs](https://github.com/google/wireit#reference)

tsdown discovers the workspace packages, cleans and emits JavaScript with source maps, and preserves module boundaries with `unbundle`. Solid uses the recommended `unplugin-solid/rolldown` plugin in two configurations for SSR and hydratable browser output. Browser entries import their shared runtime modules from the same package output. The checked-in package manifests define public entry points and Solid's conditional exports. [tsdown workspace](https://tsdown.dev/options/config-file#workspace), [Solid support](https://tsdown.dev/recipes/solid-support)

`bun run build:types` uses TypeScript 7.0.2 project references to check packages and emit declarations in dependency order. Solid's two runtime conditions share a declaration. The tested tsdown integration with the pinned native compiler requires a newer TypeScript API. The integrated JavaScript TypeScript generator failed to resolve cross-package types from a clean checkout. [tsdown declaration options](https://tsdown.dev/options/dts)

`bun run watch:packages` starts tsdown's JavaScript watcher. Add `--filter @docs-sdk-dev/reader` for a focused build. The tsdown config hook registers each package's absolute source directory so that tsdown can re-scan entry files when they are added or removed. If an entry edit lands during a watcher restart, press `r` and Enter to rescan. Run `bun run build:types` when you need to refresh types while watching, and use `bun run build:packages` to prepare the complete artifacts after changing entry files. [tsdown watch mode](https://tsdown.dev/options/watch-mode)

Use Bun with Node 22.18+ on the Node 22 line, 24.11+ on the Node 24 line, or 26 and later to build the SDK workspace. Published packages support Node 22.12 and later.

Verification uses the same package build for authoring, installed-host and release checks within each CI job. The [original toolchain comparison](build-toolchain.md) and [watch experiment](tsdown-watch-experiment.md) retain their measured results.

## Build timings

Three paired trials ran on the same Apple Silicon Mac with Node 22.23.5 and Bun 1.4.4. Each cold trial started without package output. A warm trial immediately repeated the command without a source edit. Other local verification ran during the trials, which widened the wall-time range.

| Package command                            |   Cold median (range) |    Warm median (range) | Peak cold RSS |
| ------------------------------------------ | --------------------: | ---------------------: | ------------: |
| TypeScript and Solid builder at `0a13e95a` |  8.01 s (7.58–8.98 s) |   0.23 s (0.21–0.31 s) |     1,039 MiB |
| tsdown and TypeScript project declarations | 7.66 s (7.62–16.33 s) | 11.11 s (7.19–12.57 s) |       996 MiB |

These trials measured the original uncached package commands. A full build cleans package outputs before emission, including declarations for retired files.

With the task cache in place, three paired runs of `docs context "install" --root apps/web` returned identical JSON. The uncached command took 5.70 s at the median (3.18–5.92 s). The cached command took 0.67 s (0.66–1.07 s). The standalone warm package command took 0.20 s in a smoke run.
