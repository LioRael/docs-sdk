---
description: "Publish the built site to GitHub Pages, Netlify, Cloudflare Pages, Vercel or any static host, and check changes before they go live."
---

# Deploy

A build is plain static files: no server or runtime is needed to serve them.

```sh
npx docs build
```

`dist/site` then holds the site: HTML for every page and edition, each page's Markdown under `content/`, `manifest.json`, `llms.txt`, the search index, `404.html`, `sitemap.xml`, and a page for every redirect. `dist/site` is a link to the newest revision in `dist/revisions`, so a build replaces the site in one step and a failed build leaves the last one in place.

## Before the first deploy

- Set `site.url` in `docs.config.ts` to the address readers will use, such as `https://docs.example.com`. It gives every page its canonical URL, writes `sitemap.xml` and makes link previews absolute.
- Mount the contents of `dist/site` at the path in `site.url`. For a GitHub Pages project, for example, set `url: "https://acme.github.io/manual/"` and upload the contents as the Pages artifact. Static readers can join the manifest’s `basePath` with each document route. Artifact filenames are relative to the publication directory.
- Use relative asset references inside your own CSS and JavaScript. The host serves files from `public/` byte for byte.

## Hosts

| Host | Publish | Not-found page | Moved pages |
| --- | --- | --- | --- |
| GitHub Pages | The workflow below | `404.html` | Redirect pages |
| Netlify | The copy below, publish `dist/deploy` | `404.html` | `_redirects`, real 301s |
| Cloudflare Pages | The copy below, output `dist/deploy` | `404.html` | `_redirects`, real 301s |
| Vercel | The copy below, output `dist/deploy` | `404.html` | Redirect pages |
| Any static server | The copy below | Configure it to serve `404.html` | Redirect pages |

Redirect pages send readers on at once and work on any host; Netlify and Cloudflare Pages also answer the old URLs with a 301 from `_redirects`, which search engines prefer.

For uploaders that require a directory of regular files, use `dist/deploy` as the generated upload directory. The following command replaces that directory after a successful build. Keep original images and downloads under `public/` so future builds can read them.

```sh
npx docs build && rm -rf dist/deploy && cp -RL dist/site dist/deploy
```

## GitHub Pages

This workflow builds on every push to `main` and publishes the site. In the repository's Pages settings, choose GitHub Actions as the source and set a custom domain.

```yaml title=".github/workflows/docs.yml"
name: docs
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx docs check
      - run: npx docs build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist/site
      - id: deployment
        uses: actions/deploy-pages@v4
```

## Check changes before they go live

Run the same checks on every pull request, so a broken link or an undocumented component fails before it is published:

```sh
npx docs check
npx docs build
npx docs eval
```

`docs build` fails on broken links and contract errors. `docs eval` runs the project's retrieval questions, if it has them. To see what a pull request changes, build the base branch too and compare: `npx docs impact --against ../base/dist/site --format markdown` lists the pages, editions and sections it reaches, and the URLs it would leave without a page or redirect.

On GitHub, the `docs-impact` action in this repository does that for you: it builds the pull request’s exact base commit in a separate worktree, checks current contracts against the baseline inventory digest, appends the report to the job summary and keeps one pull request comment up to date with it. Give the job `pull-requests: write`; with a read-only token, as on pull requests from forks, only the summary is written. Its `install`, `build`, `check` and `impact` inputs default to Bun commands; set them for npm, pnpm or Yarn.

```yaml title=".github/workflows/docs.yml"
on: pull_request
jobs:
  docs:
    runs-on: ubuntu-latest
    permissions: { contents: read, pull-requests: write }
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npx docs build
      - uses: ./.github/actions/docs-impact
        with:
          install: npm ci
          build: npx docs build
          check: npx docs check
          impact: npx docs impact --format markdown --against
```

Copy `.github/actions/docs-impact/action.yml` into the project, as the example's local path assumes.

## Verify a deployment

Builds and plan previews read files under `public/` from the captured project snapshot, including binary assets. If a source changes during the build, publication stops before switching the active site.

The build returns an `inventoryRevision`. Save it with the release record. Each entry in `dist/site/artifacts.json` records the byte length and SHA-256 of a published file, including public assets and adapter bundles. The inventory revision is the SHA-256 of the inventory itself.

Run `bun run docs verify --revision <inventoryRevision>` before deployment or after restoring the site to `dist/site`. Added, missing or changed files fail verification. To compare two verified directories, run `bun run docs verify --against <previous-site-directory>`. The result lists added, modified and removed paths. Older builds need a fresh build to create their inventory.

## Read a pinned publication

A content host can verify files as it reads them. Give Core the inventory digest saved at release time, a byte loader and a SHA-256 function. Opening the reader loads the inventory and manifest. Reading a document, section or asset then checks only the requested file.

```ts
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openPinnedReader } from "@docs-sdk-dev/core/reader"

const publication = await openPinnedReader(inventoryRevision, {
  readBytes: path => readFile(join(directory, path)),
  sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
})
const page = await publication.reader.read({ scope: "guide", id: "overview", dimensions: {} })
```

The same API accepts asynchronous fetch and digest implementations. Reading a path absent from the pinned inventory or receiving bytes from a different deployment raises `DOCS_ARTIFACT_INTEGRITY`.

## Read the publication's projection catalog

Run `docs projection-catalog <inventory-sha256>` to inspect what the publisher delivers. MCP exposes `docs_projection_catalog`, and `openPinnedReader` exposes `projectionCatalog()`. The catalog distinguishes the document editions in HTML and Markdown, the entity variants and relations in the semantic index, and the section editions in search. It identifies the manifest fields each target needs, where to find source evidence, and whether search indexes code blocks. Older publications return a null catalog.

## Discover a document's projections

Use `documentProjections(identity)` on a reader opened by `openPinnedReader`, or call `docs projections` with an `identity` and `expectedInventoryRevision` in its JSON request. MCP provides the same read as `docs_projections`. CLI and MCP return `status: "not-found"` when the exact edition is absent. The exact edition's HTML and Markdown entries come from the sealed inventory. Each entry gives the path, expected byte count and SHA-256, plus any losses recorded for that target. HTML also includes the public route under the published base path. This discovery reads the inventory and manifest. Read the selected artifact through the pinned reader to verify its payload.

## Reuse projections across build processes

Set `DOCS_SDK_PROJECTION_CACHE=on` for builds that share a local checkout. A build can reuse previously compiled Markdown and HTML fragments when the source text, effective link inputs and installed compiler match.

```sh
DOCS_SDK_PROJECTION_CACHE=on bun run docs build
```

The build receipt reports hits and misses. Subsequent builds still assemble documents, run contracts, and verify the published inventory. A damaged or incompatible cache entry is rebuilt from source. The disposable cache lives under `.docs-sdk/cache/projections/`. The Vite bundle cache and the development server’s in-memory projections are separate.

## Reuse index inputs across build processes

Set `DOCS_SDK_INDEX_CACHE=on` to reuse extracted search text and encoded semantic shards in a local checkout.

```sh
DOCS_SDK_INDEX_CACHE=on bun run docs build
```

The receipt reports `searchTextCache` and `semanticShardCache` hits and misses. Search refreshes the section's route, title and evidence from the current build, then creates the full search indexes. A semantic shard is reusable when its entities, evidence and incoming and outgoing relations match. The two caches live under `.docs-sdk/cache/` and rebuild from source if their bytes or compiler fingerprint change.

## Restore an earlier build

Run `docs history` to get the active build revision and the recorded revisions available on this machine. Run `docs rollback <revision> <expected-current>` with the desired build revision and the active revision you observed. Rollback verifies every file against the locally recorded inventory, then atomically switches `dist/site`. Your working source files stay at their current revisions. A repeat request for the active build verifies it again and reports `alreadyCurrent`. It preserves the live pointer and revision record and repairs the compatibility copy at `.docs-sdk/snapshot.json` if it is missing or out of date.

For a long history, use `docs history '{"limit":20}'` or supply `limit` to MCP's `docs_history` tool. Continue with `nextOffset` as `offset` and `historyRevision` as `expectedHistoryRevision`. Restart from the first page if a publication or rollback changes the history.

Keep both `dist/revisions/` and `.docs-sdk/publications/` for local rollback. The private records contain the file digests used by change impact. New manifests pin the digest of that map. If the map changes, impact and rollback report `DOCS_PUBLICATION_INVALID`; restore the original private record before retrying. Older builds without a publication record continue to support the legacy impact baseline. Rebuilding creates a record for the new build. Build and rollback share `.docs-sdk/publication.lock`. A competing activation returns `DOCS_WRITE_CONFLICT`. Use `docs history` to see the recorded writer host and process ID. An empty or incomplete lock reports `writer: null`. After an interruption, verify that the writer has exited on that host and coordinate with other publishers before removing the abandoned lock. Retry the interrupted build or rollback. A build reuses the sealed revision after verifying its inventory. If the pointer already switched, impact reads the active revision’s own inputs and the retry repairs a missing or stale compatibility snapshot.

## Serve some routes on demand

The React example includes a Fetch handler in `examples/react/src/delivery.ts`. It looks up the request pathname in the pinned manifest, follows published redirect policy and lets the host choose which scopes render on demand. A static route returns its verified HTML. The dynamic help route reads and projects verified Markdown and sends `Cache-Control: private, no-store`. Its HTML uses the portal origin and manifest mount path for the canonical URL. Language alternates point to published editions of the same document with matching values for every other dimension. The host handles assets and unknown paths and can authorize requests before invoking the handler.

For Node HTTP use `createPortalServer(publicOrigin, publication, options)` from the example. Its configured origin controls redirect targets. The Worker entry in `examples/react/src/worker.ts` takes a trusted `INVENTORY_SHA256`, a `PUBLICATION` object store and an `ASSETS` fetch binding. Both adapters read only the requested page body. The host chooses the deployment and supplies its own storage and access policy.
