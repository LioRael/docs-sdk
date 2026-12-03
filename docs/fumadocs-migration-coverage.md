# Migrating the Fumadocs documentation

The published upstream articles cover 465 source files across English, Traditional Chinese and Japanese. The unadapted migration accepts 48 of these files. A source adapter for this host builds every applicable framework version of 258 files and some versions of three more. The other 204 files have no native output in this trial. Each language counts separately. [Pinned Fumadocs source](https://github.com/fuma-nama/fumadocs/tree/794a87cef5cef0c130a207d64fcd0c79a1fd5516/apps/docs/content/docs)

| Concrete route outcome                               | Count |
| ---------------------------------------------------- | ----: |
| Native Site document with verified HTML and Markdown |   696 |
| Direct migration errors                              |   441 |
| Linked to a document the migration could not build   |    15 |
| All applicable article routes                        | 1,152 |

The host defines five framework values. Eighteen localized source files narrow their applicability with frontmatter `staticParams`. Honoring those lists removes 57 combinations from the possible 1,209. Every source file contributes at least one actual route. The source adapter strips route groups, expands parameterized folders, materializes declared framework conditions and resolves framework-relative document links. It expands tracked file includes and literal code regions from the same Git revision. Two known installation components use the commands and prose from their upstream implementations. Core projects literal tab labels, including positional labels declared in an MDX array.

The first adapter pass built 204 native articles using a closed set of local links. The second pass keeps upstream-only destinations reachable from the native articles. It checks HTML and fragment IDs in the immutable upstream deployment and retains the public URL. When upstream blog pages advertise the homepage as their canonical URL, the runner checks the actual public route and matches its page title. The 696 native articles contain 699 such link occurrences on 324 pages, covering 327 distinct destinations. The runner checks each destination in the emitted article Markdown. Page bodies come from source MDX. [Pinned upstream deployment](https://api.github.com/repos/fuma-nama/fumadocs/deployments/8217075605)

The adapter also copies source-relative images from the pinned Git tree and verifies the Lucide archive against the SHA-512 in the upstream lockfile. A literal Lucide icon assigned as page metadata becomes its original SVG in the article, with the package license retained. Native inventory revision for this run was `420239600da7e9d72f115aed56f59ad1045a13d0633e5ed0421d194c2a162021`.

The normal migration compiler then plans and applies changes, including link validation and dependency exclusions. Remaining direct diagnostics include generated TypeScript API tables, host imports, runtime components, unresolved links and missing relative assets. A blocked article retains a source path, concrete URL and reason. The counts measure native article output. Runtime widgets, the upstream navigation layout and the presentation of generated pages require separate verification.

## Reproduction

Run these commands from the Docs SDK worktree, supplying a local Git clone that contains the pinned Fumadocs commit.

```sh
bun install --frozen-lockfile
bun run check
DOCS_KEEP_MIGRATION=1 node scripts/competitive/fumadocs-broad-migration.mjs /path/to/fumadocs
```

The runner reads HTML from the pinned upstream deployment, resolves the public canonical URLs and reads the lockfile-pinned Lucide tarball. Set `FUMADOCS_HOST_CACHE` to a directory to reuse successful host verification and `FUMADOCS_LUCIDE_TARBALL` to reuse the same downloaded archive. `hosted-links.json` records the source file, original destination, verified public target and pinned HTML hash for every rewrite.

The last stderr line gives the trial directory. `coverage.json` maps each concrete route to its original source file, locale, applicable framework, disposition and direct diagnostics. `plan.json` contains the normal CLI migration plan. The applied project and Site build are in `host` and `host/dist/site`. The runner checks every accepted document's route, title, HTML heading and Markdown artifact. It also checks the complete upstream GitHub integration code sample and distinct Next.js and Astro instructions in the two published feedback guides.

## Publish every applicable route

A second build combined all 696 native articles with 456 complete Markdown exports from the same upstream Git revision. The exports came from the upstream deployment's 30 published Markdown bundles. The runner verifies each bundle by SHA-256, checks its source annotation, and retains both the original Git bytes and the captured projection. Each hosted article includes a link to its original interactive page. [Capture checksums](../scripts/competitive/fumadocs-hosted-captures.json)

All 1,152 routes returned nonempty Markdown through the pinned Reader and shipped an HTML page. All 189 moved URLs redirected to their expected destinations. The semantic loader confirmed both source revisions for each of the 456 hosted articles. In the published manifest, 291 hosted articles reported Web projection warnings from markup in the upstream export. The remaining 165 hosted articles and all 696 native articles had no projection warnings. The trial measures route availability, source integrity and declared losses. Visual and interactive parity with the original host were outside the trial. [Combined build receipt](../scripts/competitive/fumadocs-hosted-results.json)

Run the following after the native trial, supplying its retained directory and a new project directory. The optional fourth argument names a local cache of the original capture bytes. The generated project includes its migration receipt and a route-by-route file, `migration-routes.json`, with the source, original URL, published URL, migration mode and warning count.

```sh
node scripts/competitive/fumadocs-hosted-migration.mjs /path/to/fumadocs /path/to/native-trial /path/to/new-project
```

The December 2 follow-up rebuilt the same source tree under two different parent directories. Both complete Reader receipts, route dispositions, warning counts and inventory digests matched. The Site keeps Vite's source-path manifest in its internal build/cache boundary and calculates publication identity from the emitted assets and renderer.

At Docs SDK revision `12a63d75`, two new projects rebuilt from the retained native inputs and all 30 checksum-verified upstream Markdown bundles. Both produced the same route-by-route report, manifest and artifact inventory. Verification read all 4,834 inventoried files in each directory and matched their size and SHA-256. The inventory revision is `ca374e49463f7c59d75482ce00a007a449f0982d5659dcd19c25b09302e514f7`.

Compared with the previous inventory (`6bb16cf0…`), the route-by-route report was byte-identical. The manifest's document records, semantic index references, navigation views and projections were identical. The manifest's snapshot and build revision changed, as did the emitted site assets and HTML.

At product revision `b7b03b650d248d4f00d212bcac38c9c240a557a1`, two independent SDK checkouts each installed the frozen dependencies, ran the TypeScript checks and rebuilt the publication in a fresh directory with `DOCS_SDK_WEB_CACHE=off`. Both runs used the retained native coverage and the 30 checksum-verified bundles from the pinned Fumadocs deployment. The route dispositions matched the prior run byte for byte. The Reader verified 1,152 articles, including 696 native articles and 456 captured projections. All 189 redirects passed, and 291 hosted articles retained projection warnings.

The receipt, route report, manifest and artifact inventory matched byte for byte between builds. Verification read every one of the 4,834 inventoried files in each directory and checked its size and SHA-256. The new inventory revision is `87092248d56905c49ac7e42e38c02f01ca8ea0eaefa4c018197dc6c4cd991095`. Compared with the preceding product revision, the manifest differs only in its build revision. The [machine-readable receipt](../scripts/competitive/fumadocs-hosted-results.json) records the hashes of all four comparison files.
