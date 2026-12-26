---
dimensions: { locale: en }
description: "Run release checks for new docs, inspect the built pages and verify what readers and agents see."
---

# Verify documentation changes before publishing

## Run checks before releasing new docs [#release-checks]

Start with the checks declared in the project. In a scaffolded site, run these commands to check the documentation sources and build the publication.

```sh
npm run check
npm run build
```

For a Site SSR change, use the installed CLI to run `docs build --ssr` and `docs start`. Fetch a real route and verify its heading and article text in the returned HTML. See [server deployment](/site/deploy/#serve-the-site-at-request-time).

Open the resulting page in the preview, follow a link to it, and check any heading link you documented. Read its Markdown artifact as well when an agent will consume the result. For a change to a shared template, check a second page that uses it.

With the current CLI, `docs check --changed` checks the affected documents against the local publication. Use `docs audit --site` after building to inspect the published links, redirects and metadata. If the project has retrieval cases, run `docs eval` and check that the reader's question still finds its intended section.

If a guide contains runnable code, check the reader's steps in a trusted project. For registered examples with verification enabled, run `docs verify-examples --allow-execute`. For an [executable tutorial](/agent/executable-guides/), run `docs verify-guide tutorial.md --allow-execute`. Inspect the report for skipped steps and check that the tested files match the ones you plan to release.

A build error should identify a file, section or diagnostic code. Reproduce the failure with the project's own command, fix the source it identifies and rerun that command. Report the page and the observed result alongside any checks that could not run.

## Review a shared template change

For a section reorder, include `artifactDiff: true` in the JSON request to `docs plan` to compare the original and candidate deliveries. Read `docs plan-artifacts <planId>` to inspect changed paths, byte counts and digests. Follow the returned offset through the complete result. The comparison belongs to the saved plan, so a reviewer can inspect it after another author edits the project. Apply the reviewed plan and rebuild before serving the change.
