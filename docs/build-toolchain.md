# Build and Toolchain 2.0

For current development commands and package build ownership, see [Package build and watch](package-build.md). The results below describe the original TypeScript 7 migration.

At `0a13e95a`, the workspace built 14 ESM packages with Microsoft TypeScript 7.0.2 project references. The build checked package sources and emitted JavaScript, declarations, and linked source maps. Solid used the same declaration pipeline and compiled its authored TSX directly to SSR and hydratable DOM JavaScript. Bun 1.4.4 formats the workspace and checks apps, tests, scripts, and the package sources those consumers import. Vite continues to build applications and Site publications.

## Build and publication

| Stage               | Baseline `33d496c7`                                                             | TypeScript 7 migration at `0a13e95a`                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package graph       | TypeScript 6 `tsc -b` emits JavaScript, `.d.ts`, and preserved JSX              | Native TypeScript 7 `tsc -b` emits JavaScript and `.d.ts`. Solid requests declarations only.                                                             |
| Solid runtime       | The Solid compiler reads emitted `.jsx` and writes the SSR and browser variants | The Solid compiler reads authored `.tsx`, lowers JSX in memory, and composes its maps with the type erasure step. Both conditions share one declaration. |
| Workspace consumers | Bun checks the root project, including all package source roots                 | Bun starts at the root consumer project. Package projects check their own source roots and use the same unused-local rule.                               |
| Package manuals     | `docs:package` forces a full rebuild                                            | `docs:package` uses the incremental package build.                                                                                                       |
| Site verification   | Chromium shards rebuild workspace packages after restoring the publication      | The publication job builds packages once and ships their output with the Site and Playground fixtures to the docs job and three Chromium shards.         |

The npm alias `typescript-native` selects the build CLI explicitly. `typescript` remains at 6.0.3 for TypeScript source analysis, OpenAPI JSON positions, Twoslash, generated API references, and Solid's type erasure. Package consumers install the same runtime dependencies and use the existing export conditions. JavaScript modules stay separate, retaining dynamic imports, React client directives and server entries. CSS and runtime assets still ship through their package manifests. [Microsoft TypeScript 7 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)

TypeScript owns project scheduling, diagnostics and incremental declaration invalidation. Solid's runtime output depends on the source bytes, build script and locked compiler. The build checks the fingerprint and output presence before reusing it. Missing compiler outputs invalidate the owning project's build info. An obsolete output triggers a rebuild of its package. `bun run build:packages --clean` clears the generated package directories.

## Candidate results

The experiments used the actual Docs SDK source on an Apple Silicon Mac14,9 with 16 GiB of memory. Timing samples used Node 22.23.5, Bun 1.4.4, Solid compiler 2.0.2, TypeScript 6.0.3 and 7.0.2, and tsdown 0.23.8. Filesystem caches were warm. Cold package builds started without `packages/*/dist`. Warm builds immediately repeated the command. For the edit trials, the script restored the corresponding cold output and source metadata before measuring each edit. Wall time and maximum RSS come from `/usr/bin/time -l`. Concurrent machine load accounts for part of the wall-time variation.

The baseline and selected workspaces each ran three paired trials. Values are the wall-time median with the observed range in seconds.

| Workspace trial            |             Baseline |          Selected |
| -------------------------- | -------------------: | ----------------: |
| Cold build                 | 32.07 (12.58–160.95) | 5.41 (2.95–21.45) |
| Warm no-op                 |     0.16 (0.12–0.47) |  0.22 (0.13–0.25) |
| Reader source edit         |  24.68 (10.93–64.67) |  0.18 (0.17–0.32) |
| Core declaration-only edit |  11.99 (11.12–45.09) | 2.99 (2.98–38.20) |
| Solid TSX source edit      |     1.20 (1.17–3.21) | 0.81 (0.75–12.57) |
| Maximum cold RSS           |            1,282 MiB |         1,048 MiB |

The isolated baseline build stage uses TypeScript 6 checking and emit together. The selected build stage uses TypeScript 7 checking and emit together. The native declaration-only stage measured 20.07 (13.90–21.71) seconds and peaked at 964 MiB RSS in three cold trials. The selected no-op is 60 ms slower at the median and preserves existing output timestamps and bytes.

| Hybrid workspace trial           |              Cold |             Warm | Solid rendered attribute edit | Maximum cold RSS |
| -------------------------------- | ----------------: | ---------------: | ----------------------------: | ---------------: |
| B — Bun + native declarations    | 4.67 (3.99–12.83) | 0.29 (0.28–0.44) |              0.54 (0.53–0.76) |        1,027 MiB |
| D — tsdown + native declarations | 4.40 (4.38–12.12) | 0.90 (0.57–1.17) |              0.98 (0.93–2.34) |          989 MiB |

The hybrid trials ran native declaration emission followed by JavaScript emission in one measured subprocess chain. They include three runs per cell. B used the Bun CLI for non-Solid packages and the Bun API with the Solid plugin for Solid. D used tsdown for JavaScript. Both wrote to scratch output and left workspace dependencies external. The B and D timing rows measure the attempted build commands. The integrity checks below exposed failures in packaging or maps.

C with classic TypeScript declaration generation measured 113.47 (81.07–145.87) seconds across two full-workspace runs with existing reference dependencies and a maximum RSS of 1,605 MiB. Its combined time includes JavaScript and DTS generation. A cold installed consumer, a no-op cache and edit timing were inapplicable after the packaging failure. A has JavaScript timing below and lacks declarations in the released Bun versions tested.

The standalone JavaScript trials supplied the same real source groups and wrote to scratch directories. The Bun CLI preserves modules with `--no-bundle` and was run on the packages without Solid JSX. Its published API build was tested separately with relative imports kept external and a Solid `onLoad` hook. The tsdown trial used `unbundle`, with a Rolldown `transform` hook invoking the official Solid compiler. Each cell is the median and range of three wall-time samples in seconds.

| Source scope          |          Bun CLI |   Bun API plugin |           tsdown |
| --------------------- | ---------------: | ---------------: | ---------------: |
| Reader                | 0.03 (0.02–0.11) | 0.05 (0.04–0.58) | 1.17 (0.76–1.23) |
| Core                  | 0.20 (0.03–0.31) | 0.16 (0.08–0.16) | 2.43 (0.78–3.19) |
| Solid SSR and browser |                — | 0.26 (0.04–0.40) | 3.00 (1.27–4.57) |
| React and Next        | 0.04 (0.02–0.09) | 0.13 (0.09–0.25) | 1.30 (0.81–2.74) |
| Node and CLI          | 0.12 (0.11–0.23) | 0.14 (0.12–0.44) | 2.10 (1.33–2.32) |
| Workspace             | 0.72 (0.58–0.77) | 0.92 (0.88–1.22) | 4.24 (3.87–4.82) |

| Candidate                               | Result and decision                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Baseline                                | All 14 packages use the JavaScript TypeScript compiler for emit, followed by the Solid pass. The baseline keeps emitted JSX and uses TypeScript's own incremental graph.                                                                                                                                                                                                                                     |
| A — Bun native                          | `bun build packages/reader/src/index.ts --dts --outdir <scratch>` and `Bun.build({ dts: true, ... })` exited successfully with only `index.js` on Bun 1.4.4. The CLI repeated that behavior on 1.4.5. A declaration stage is required.                                                                                                                                                                       |
| B — Bun plus TypeScript 7               | The unbundled Bun CLI preserved the leading React directive. The API plugin moved it after imports on `document-client.js` and `next/client.js`. Its Solid maps used transformed code in `sourcesContent`. A hybrid requires a separate declaration pass plus a separate Solid integration and output management for different JavaScript paths.                                                             |
| C — tsdown declaration generation       | The Solid Rolldown transform and unbundled JS are viable. The classic declaration generator required TypeScript 6. Resolving TypeScript 7 produced `TypeScript 7.0.2 does not provide the classic TypeScript API required by DTS generation`. The TS6 generator ran against built workspace references. It adds a second workspace emit pass and tsdown 0.23.8 requires Node 22.18+ within the Node 22 line. |
| D — tsdown plus TypeScript 7            | The unbundled JavaScript phase and native reference declaration phase execute independently. This retains the separate JavaScript package orchestration and adds Rolldown module outputs. Reusing the existing Core manifest omitted `dist/_virtual/_rolldown/runtime.js` from the tarball. Node rejected the packed content-schema entry with `ERR_MODULE_NOT_FOUND`. The same JavaScript layout affects C. |
| Selected — native TypeScript plus Solid | One reference build checks and emits ordinary packages and Solid declarations. Solid emission stays scoped to the single package. This preserves React directives, the ESM module layout, and linked authored maps with one incremental scheduler for the package graph.                                                                                                                                     |

The two JS candidates passed the Reader's 8192-byte gzip cap in the scratch consumer bundle. The installed Reader package remained dependency-free. The packed size increased with linked maps and embedded sources. [Bun 1.4.4 API](https://github.com/oven-sh/bun/blob/bun-v1.4.4/packages/bun-types/bun.d.ts), [Bun 1.5 declaration feature tracker](https://github.com/oven-sh/bun/issues/49571), [tsdown unbundle](https://tsdown.dev/options/unbundle), [tsdown declaration options](https://tsdown.dev/reference/api/Interface.DtsOptions)

| Output                                |  Baseline | Bun API probe | tsdown probe |  Selected |
| ------------------------------------- | --------: | ------------: | -----------: | --------: |
| Reader browser bundle, bytes          |    21,228 |        21,465 |       21,457 |    21,228 |
| Reader browser bundle, gzip bytes     |     7,971 |         8,051 |        8,048 |     7,971 |
| 14 release tarballs, compressed bytes | 2,032,413 |             — |            — | 3,749,751 |

## Type checking and declaration integrity

Bun check and both TypeScript compilers accepted the original root project with its built references. The stable native binary was tested separately from `@typescript/native-preview@7.0.0-dev.20260707.2`. `tsrs@7.1.0-beta.tsrs9` reported five `TS7031` diagnostics in the contextual destructuring bindings of `packages/web/src/runtime.ts` on the same baseline inputs. Bun remains the fast consumer checker. Native TypeScript checks project references as part of emission. [Bun type checking](https://bun.sh/docs/runtime/check), [tsrs status](https://github.com/oxc-project/tsrs/blob/main/docs/STATUS.md)

Baseline checker times are individual full-scope observations. The consumer checker row reports three measurements of the narrower root consumer project.

| Checker                         |          Wall time | Maximum RSS |                  Result |
| ------------------------------- | -----------------: | ----------: | ----------------------: |
| Bun 1.4.4 on baseline           |             2.05 s |     424 MiB |                    Pass |
| TypeScript 6.0.3                |           146.25 s |   1,097 MiB |                    Pass |
| TypeScript 7.0.2                |            13.84 s |   1,582 MiB |                    Pass |
| Microsoft native preview        |            14.33 s |   2,132 MiB |                    Pass |
| tsrs 7.1.0-beta.tsrs9           |             3.41 s |     442 MiB | TS7031 in five bindings |
| Bun 1.4.4 on selected consumers | 3.01 (2.74–4.61) s |     403 MiB |       Pass in 801 files |

TypeScript 7 changed the declaration snapshot hashes for 17 public subpaths. The export comparison found the same 2,382 names. It compared 1,124 value types and 784 declared types with the TypeScript 6 checker. The 56 bidirectional assignment mismatches were the same symbols and directions as the control comparing two independent baseline copies. Those results include distinct workspace symbol identities such as `unique symbol`. The API snapshot uses the same signature hashing and preserves its existing gate. Installed hosts compile against the emitted declarations with their own TypeScript setup.

## Formatting

`bunfig.toml` now owns the formatter options, ignore paths and the MDX override for `examples/next/content/pages/guide/profiles.mdx`. The migration removed `.prettierrc.json` and `.prettierignore`. Existing `prettier-ignore` comments keep their meaning in Bun and protect source-sensitive examples. The native file list also includes Vue, Svelte and TOML. The Code module diagnostics fixture retains its original bytes because the test replaces a literal part of its source text. [Bun formatter settings and ignore comments](https://bun.sh/docs/format)

Import sorting, package-manifest sorting, and JSDoc reformatting were evaluated in read-only formatter runs. They would rewrite 875, 26, and 223 files, respectively. The import-sort probe kept the workspace side-effect import above the ordinary imports. The migration retains the existing ordering and annotation text and enables native formatting for the additional supported formats. Both the MDX override file and the TOML fixture are byte-identical to the baseline.

## Verification

[GitHub Verify](https://github.com/LioRael/docs-sdk/actions/runs/47434950060) passed on `03c7cd15`. It ran 13 successful jobs, with the PR-only impact job skipped on workflow dispatch. The matrix recorded 918 passing Node tests, one skipped optional Meilisearch integration, and 360 Chromium tests. Format, snippet check, types, Oxlint, package targets, packed manuals, independent npm/pnpm/Bun hosts, SSR and hydration, React/Next RSC, installed Vite hosts, and retrieval and startup budgets passed. The official publication built 572 documents. The Playground publication and its browser fixture built 109 and 122 documents.

| CI measurement                              |   Baseline |   Selected |
| ------------------------------------------- | ---------: | ---------: |
| Total Verify wall time                      | 6 min 53 s | 6 min 03 s |
| Publications job                            |       82 s |       84 s |
| Official Site build step                    |       55 s |       47 s |
| Node test preparation by shard              |    18–26 s |     6–10 s |
| Chromium package builds across three shards |       76 s |        0 s |
| Chromium restore step by shard              |      3–4 s |      4–5 s |

These are observations from one green run per revision. GitHub runner load and differences in the publication step boundaries limit the wall-time comparison. The Chromium build removal follows directly from the workflow and the recorded step times. [Baseline Verify](https://github.com/LioRael/docs-sdk/actions/runs/47428074911), [Selected Verify](https://github.com/LioRael/docs-sdk/actions/runs/47434950060)

Local release packing produced 14 `0.3.0` tarballs. Their lengths and SHA-512 digests matched the release manifests. The tarballs contain linked source maps with original source content. The Reader consumer built to 7,971 gzip bytes. Official and Playground retrieval recall was 1.000, with MRR of 0.8933 and 0.9381. The startup resource check reported zero violations. The official audit passed against its working snapshot, and the documentation check reported zero errors and 251 derivation warnings.

A separate Node 22 probe verified that a no-op kept 1,481 emitted files byte- and mtime-identical. Removing the Solid browser JavaScript and map and a Reader declaration caused the next build to regenerate them. Removing an authored TSX file deleted all five generated products. The clean command cleared every package output directory. The direct source-map test traces a function name in both Solid variants to its original TSX line and column.

The first branch CI run caught a literal replacement in the Code module diagnostics fixture after importing TOML formatting. The follow-up restores the fixture and adds one path to the formatter's ignore list. A contextual-navigation Playwright case also failed locally under load on both builds. The GitHub suites provide the full runner-level acceptance record.

## Reproduction

Use isolated checkouts of `33d496c7` and `0a13e95a` and install each revision with `bun install --frozen-lockfile`. In those historical checkouts, use `bun run build:packages --clean` before cold trials, then time `node scripts/build-packages.mjs` with `/usr/bin/time -l`. Repeat without cleaning for warm trials. Restore both source and the generated package outputs before each isolated edit. The Reader and Solid probes appended one comment to `packages/reader/src/reader.ts` and `packages/solid/src/document.tsx`. The Core probe exported a type in `packages/core/src/context.ts`, exercising reference and declaration propagation. Keep the TypeScript 6 and TypeScript 7 CLIs separate when testing checker parity.

For Bun JavaScript, run `bun build --no-bundle --target node --root packages --sourcemap=linked --outdir <scratch>` with every `.ts` entry in the selected packages. For the API trial, keep package and relative imports external, compile Solid `.tsx` with `transform({ generate, hydratable: true, sourceMap: true })`, and feed the result to Bun as TypeScript. For tsdown, use an entry glob over the same files, `format: "esm"`, `unbundle: true` and `sourcemap: true`. Use the Solid compiler in a Rolldown transform for each Solid target. The C probe enables `dts: { generator: "tsc" }` with TypeScript 6 installed. The B and D experiments exercise `tsc -b tsconfig.packages.json --emitDeclarationOnly` with the native binary as their declaration phase.
