---
description: "Verify the reader-visible result from a local build."
---

# Verify documentation changes before publishing

Start with the checks declared in the project. In a scaffolded site, check the documentation sources and build the publication:

```sh
npm run check
npm run build
```

Open the resulting page in the preview, follow a link to it, and check any heading link you documented. Read its Markdown artifact as well when an agent will consume the result. For a change to a shared template, check a second page that uses it.

With the current CLI, `docs check --changed` checks the affected documents against the local publication. Use `docs audit --site` after building to inspect the published links, redirects and metadata. If the project has retrieval cases, run `docs eval` and check that the reader's question still finds its intended section.

A build error should identify a file, section or diagnostic code. Reproduce the failure with the project's own command, fix the source it identifies and rerun that command. Report the page and the observed result alongside any checks that could not run.
