# Migrating the Fumadocs documentation

The published upstream articles cover 465 source files across English, Traditional Chinese and Japanese. The unadapted migration accepts 48 of these files. A source adapter for this host builds every applicable framework version of 84 files and some versions of nine more. The other 372 files have no native output in this trial. Each language counts separately. [Pinned Fumadocs source](https://github.com/fuma-nama/fumadocs/tree/794a87cef5cef0c130a207d64fcd0c79a1fd5516/apps/docs/content/docs)

| Concrete route outcome | Count |
| --- | ---: |
| Native Site document with verified HTML and Markdown | 204 |
| Direct migration errors | 549 |
| Linked to a document the migration could not build | 399 |
| All applicable article routes | 1,152 |

The host defines five framework values. Eighteen localized source files narrow their applicability with frontmatter `staticParams`. Honoring those lists removes 57 combinations from the possible 1,209. Every source file contributes at least one actual route. The source adapter strips route groups, expands parameterized folders, materializes declared framework conditions and resolves framework-relative document links. It expands tracked file includes and literal code regions from the same Git revision. Two known installation components use the commands and prose from their upstream implementations. Core projects literal tab labels, including positional labels declared in an MDX array.

The normal migration compiler then plans and applies changes, including link validation and dependency exclusions. Remaining direct diagnostics include generated TypeScript API tables, host imports, runtime components, unresolved links and missing relative assets. A blocked article retains a source path, concrete URL and reason. The counts measure native article output. Runtime widgets, the upstream navigation layout and the presentation of generated pages require separate verification.

## Reproduction

Run these commands from the Docs SDK worktree, supplying a local Git clone that contains the pinned Fumadocs commit.

```sh
bun install --frozen-lockfile
bun run check
DOCS_KEEP_MIGRATION=1 node scripts/competitive/fumadocs-broad-migration.mjs /path/to/fumadocs
```

The last stderr line gives the trial directory. `coverage.json` maps each concrete route to its original source file, locale, applicable framework, disposition and direct diagnostics. `plan.json` contains the normal CLI migration plan. The applied project and Site build are in `host` and `host/dist/site`. The runner checks every accepted document's route, title, HTML heading and Markdown artifact. It also checks the complete upstream GitHub integration code sample and distinct Next.js and Astro instructions in the two published feedback guides.
