# A Fumadocs help portal

Run from the repository root.

```sh
bun install --frozen-lockfile
bun run build:packages
node --import tsx examples/fumadocs/src/help.ts
```

The example loads an existing FAQ as a Fumadocs static source. Fumadocs chooses the URL and builds the navigation tree. The help view uses the page returned by the loader, adds a support footer with Docs SDK and produces a detached release note. Pass a Markdown file path as the last argument to try another FAQ.

The integration test runs the installed loader, follows the generated route and checks that a later source edit updates live help while the previously detached content retains its original wording. The default Docs Site is optional.

[Fumadocs Loader API](https://fumadocs.dev/docs/headless/source-api)

A host can also pass an MDX file. The example maps its local `SupportNote` name to the built-in `Callout` text projection. The loader retains the original MDX. The portable codec returns the original source, top-level source offsets, projected blocks and a located informational record for each reduced component block. Expressions and modules without a static projection report an error.

Run `node --import tsx examples/fumadocs/src/coverage.ts` after building the packages to audit the sample catalogue. Pass an OpenAPI filename and a host Markdown page to audit another pair. Expected operations come from the provider, while references, revision pins and routes come from the installed Fumadocs loader. The report lists covered and missing operations, stale or unpinned citations and referenced targets the source no longer supplies. Pass pages already selected for the requested edition and audience to `auditReferenceCoverage`.


## Serve the handbook

Run `node --import tsx examples/fumadocs/src/server.ts` and open the printed handbook URL. The Fumadocs loader combines the existing FAQ and the OpenAPI provider’s operations as named sources. React Router serves the handbook through a server-rendered catch-all route. Its loader resolves the requested pathname against Fumadocs, whose page tree supplies navigation. Removing an operation makes its former URL return the router’s 404 page. The host renders FAQ content with its support footer and API pages with the provider’s method, path, description and response statuses. Follow **Read as Markdown** on the FAQ to fetch the composed article at its Fumadocs URL with `?format=markdown`. The response includes the support footer and the text projection of the host’s MDX component. Restart the example to read updated sources.

Run `bunx playwright test tests/fumadocs-site.spec.ts` to exercise both sources over HTTP and check the navigation and routes after an operation is removed.

## Compile the host’s MDX collection

From `examples/fumadocs`, run `node --import tsx --import ./src/register-mdx.mjs ./src/generated.mjs` after building the workspace packages. Fumadocs MDX discovers files in `content/support`, compiles their React bodies and supplies route and frontmatter data to the loader. The example renders the host’s `SupportNote` component and projects the loader’s raw MDX into portable help with the Docs SDK alias. Its JSON output includes both representations, located projection losses and the detached content.

Fumadocs hands the original MDX to the collection schema before compiling the React body. The schema retains that source for the Docs SDK projection and its detached release. An edit after compilation takes effect on the next generation. [Fumadocs collection API](https://www.fumadocs.dev/docs/mdx)

Add `--serve` to the collection command to open the compiled pages over HTTP. On `/support/licensing`, open **Renewal window** with the mouse or keyboard. Its Markdown alternate includes the same receipt instructions and the support footer. On `/support/terms`, Fumadocs evaluates the host's MDX expression inside **Grace period**. A request for `?format=markdown` on that page returns HTTP 406 and the source diagnostic. The other pages keep their own alternates. Set `PORT` to change the default port of 4184.

The upstream adoption check exercises one real Fumadocs article across three paths. Run `node scripts/competitive/fumadocs-adoption.mjs <fumadocs-checkout>` from a built SDK checkout. It reads the pinned Page History MDX, renders it with the Fumadocs loader and React, and attaches a Reader-consumed package export. It then generates that companion from the host's actual heading data with a Docs SDK collection and template. Both approaches retain the original article HTML and navigation. Finally it previews and applies migration to Docs Site and checks the title, description, normalized route and all six heading anchors. This sample uses a local React renderer for the Fumadocs code-tab elements and leaves the original source bytes intact.
