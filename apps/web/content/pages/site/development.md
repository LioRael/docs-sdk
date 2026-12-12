---
dimensions: { locale: en }
description: "Use the dev server to preview edits, diagnose a failed build and learn why an old page can stay visible."
---

# Develop and preview a site

Run these commands from the documentation project's root. In a monorepo, pass `--root apps/docs` if the documentation belongs to a different package. Use the `docs` binary from that package so the configuration and compiler come from the same installation.

```sh
docs dev
docs check
docs build
docs audit --site
```

Use `dev` while editing. The current Site rebuilds when project inputs change and serves the last successful build when an edit cannot compile. After a rebuild, an open page whose content changed updates in place and keeps its scroll position, focus and open accordions. A page the edit did not change stays as it is. A change the page cannot apply in place, such as a new client script, reloads it. If an edit fails, read the first compiler diagnostic in the terminal. Keep the preview open while you fix the error. A new file under `content/` is discoverable unless its folder is reserved for a different resource or excluded by the project's discovery rules.

## Inspect a surprising result

| Symptom                                               | Check                                                                                                                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A page appears in search but has no sidebar entry     | Review its navigation placement and hidden settings. Placement can change independently of publication.                                                    |
| A route is missing in a clean deployment              | Compare the manifest and output directory with the deployment's uploaded files. Match the base path used at build time.                                    |
| The HTML looks right but agents see different content | Read the Markdown projection and follow its evidence in `docs context`. A native view or island supplies the browser presentation.                         |
| Source data changed but the site did not              | Check the selected source snapshot or lock before forcing a rebuild.                                                                                       |
| A shared edit affected more pages than expected       | Run `docs impact` against the previous successful publication. Use `docs explain` to find the source, template or dependency that contributed the section. |

## Verify the deployment shape

For a static deployment, serve the output directory and fetch a deep route and one of its assets. For Node SSR, build with `docs build --ssr` and start that revision with `docs start`. Verify an actual request under the deployment's base path. Test both allowed and denied requests when the site uses [access policies](/site/access/).

Run [retrieval evaluation](/site/search/#keep-a-regression-question) against the same publication you audited. When renaming pages, use `docs impact` to review removed routes and [declare redirects](/site/navigation/#move-a-published-page) for published links.

## Test the optional Markdown build parser [#optional-markdown-parser]

The source workspace supports an opt-in Sätteri backend for ordinary Markdown during `docs build`. Install `satteri@0.11.7` as a dev dependency in the documentation project. Leave the environment variable unset to keep using the default. MDX and known source-range edge cases keep their existing parser, and the native dependency is not included in the published reader assets.

```sh
DOCS_SDK_MARKDOWN_PARSER=satteri docs build --profile
```

On the same project, compare a clean build with and without the option. Check the published Markdown and the anchors in the manifest, as well as elapsed time. If the build reports `DOCS_MARKDOWN_PARSER`, see [project and configuration diagnostics](/reference/diagnostics/#project-configuration).
