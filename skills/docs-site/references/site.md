# Maintain a site

Find a neighboring page and follow its scope, frontmatter and link conventions. Ordinary prose belongs in Markdown. Use a supported MDX block or structured JSON when it improves the published result. Start with `content/<scope>/<id>.md`. Existing projects can keep pages under `content/pages/`. Relative links should still lead to their intended sections after the build.

Use `node_modules/@docs-sdk-dev/site/docs/index.md` to find the matching guide. For TypeScript pages, open `node_modules/@docs-sdk-dev/site/docs/site/authoring.md` directly. If missing, check the version in the installed Site package manifest. Releases such as npm 0.8.1 lack the manual. When online, consult the [authoring guide](https://docs-sdk.dev/content/site/authoring/index.md) and verify its signatures against the local declarations. Offline, rely on those declarations and neighboring examples.

A semantic `.ts` page default-exports Content API data. A native `.tsx` page default-exports a component for the actual host. A hybrid page exports the canonical `body` and renders it through that host's Content renderer. Use the host's native TSX and put helper files in an underscore-prefixed directory. Match registered content types to the same project extension in every format.

For access-controlled pages, provide semantic `body` or `projection.markdown` so the host can render the authorized subset. Keep private Next.js Views in a trusted server loader on the authorized publication. Generated App Router routes and the public registry contain public views.

After changing a hybrid page, compare the order and anchors of its visible sections with the published Markdown and Outline. Use semantic content or a Markdown projection to explain the view to a reader without the web UI. For an interactive route, test the production build both without JavaScript and with the actual interaction. Keep build-only dependencies outside client modules. Read the published content when the task needs facts from an untrusted project.

For organization, read the installed navigation guide. Use a folder's existing metadata to place the page. For a named view, default-export `defineNavigation` in `content/navigation/<id>.navigation.ts` and use `nav.directory` to include existing folders and their ordering. A locale or version that changes _which edition is published_ belongs in its dimensions. A runtime choice such as a preferred package manager belongs in reading context. Build and inspect the identity, dimensions and actual route of each requested edition.

A page inherits its outline policy from directory metadata or the project. Use a named `*.outline.ts` definition for reuse and `outline: null` to restore the host default. Inspect the effective policy and source with `docs explain /page`. When changing a semantic anchor, verify a direct fragment link, Reader output, and search citations after building. Keep extension renderers anchored to their portable projection. For two Reader-bound instances in one page, give each a distinct `anchorPrefix` and verify both links reach their own content.

The default theme supplies English, French and Simplified Chinese. For other axis names use `role: "locale"`. Put isolated interface copy overrides in `site/labels/<locale>.json`. Localize page titles in editions and navigation group titles in folder metadata.

For a Site theme plugin, look for the `siteThemes` Extension contribution in the installed appearance guide and `docs add --package @docs-sdk-dev/site` in the installed CLI. Preview the named resource and apply its review when authorized. If this release only documents explicit composition, reuse its existing theme and imports. Independently verify a framework host against that host's plugin API.

For server-side public ranking providers, read “Use a search provider” in the installed Site search guide. Keep protected views on local search.

For styling, consult the installed appearance guide. Change a token for an accent or spacing. Use a layout or full theme when the structure changes. Test a rendered page in the affected appearance and viewport.

Use `draft: true` for pages and generated records that should be visible in local development only. Check the built site, public search and Markdown before publishing.

For generated pages, trace the source. Keep shared template data next to the template. Use a qualified `.data.json` field overlay for edition-specific copy, and review the named upstream field when the build reports `DOCS_OVERLAY_STALE`. Edit a declaration or input record when the facts changed. When one edition needs a lasting manual exception, check the installed scaffold preview and its projection losses before applying the reviewed revision.

## Review derived content

1. Run `docs derivations --help` in the project. Use `docs derivations --status stale --json` to locate affected editions, then filter by document, dimension or context. Inspect missing and untracked results when adding a policy. Each source-to-target row carries the edition identities, context and source locations.
2. Read the exact source edition and compare it against the baseline. Follow `docs explain TARGET` to update a generated page's source. Update each selected target and inspect the derived edition against all of its dependencies.
3. Run `docs check` and verify the affected routes or Markdown. Run `docs derivations plan` with the same target selection and pass the report’s `sourceReview` through `--source-review` to require unchanged sources. Review the batches before confirming. Limit the plan to reviewed editions.
4. Pass the plan's `review` value to `docs derivations confirm <review>` after validation and authorization to record the review. A stale plan requires fresh inspection. Confirm that the intended rows are current and include the generated `docs.derivations.json` changes with the content edits.

Use the installed edition guide for deriving languages, framework variants, or custom Extension facts. Configure a dimension policy to infer sources from file placement. Use `derivedFrom` to select sources explicitly and `derivedFrom: false` for independent content.

## Metadata and social previews

Read the [official metadata guide](https://docs-sdk.dev/site/metadata/) when changing SEO, social cards, or indexing. Use `content/metadata.ts` for shared metadata, a scoped declaration under `content/pages/` for directory or edition defaults, and page metadata for an individual override. Place the shared image at `content/og.png` or a page image beside its source as `<document>.og.png`. For automatic cards, enable `openGraph: { image: "auto" }` and install the renderer documented for that SDK version.

Choose article fields explicitly with `showMetadata`. To support structured consumers, keep user-defined fields in custom metadata and validate them with a project or named Standard Schema. Read system and semantic values from the Reader, manifest or diagnostics when needed.

Set `site.url` to the eventual deployment URL and mount path. Inspect the built HTML without JavaScript and request its social image directly. Compare canonical, alternates, indexing directives, and sitemap membership for the changed editions. When the site uses access control, make the same requests anonymously and verify that protected routes and their images remain outside public output. Use `docs audit --site` and the dev inspector to locate configuration and rendering problems.

## Prepare a deployment

Run `docs deploy --help` against the installed CLI to check the available targets. If it lists the staging command, build first and run `docs deploy static` or the matching platform target, then verify it with `docs deploy verify <target>`. Use `docs build --ssr` before staging Node and keep the server output private. Report the verified inventory SHA separately from a remote deployment.
