---
description: Review a Lenso Docs checkout, migrate compatible content and shared templates to a separate SDK project, and compare its published editions.
---
# Migrate from Lenso Docs

Place a copy of the old checkout under a working directory. Include its built `dist/_docs/manifest.json` to compare routes and preserve its published heading fragments. Run these commands from the working directory using the Docs SDK CLI.

```sh
docs migrate lenso legacy --preview
docs migrate lenso legacy --scope examples/cli --source-base https://old.example.org --preview > reviewed.json
docs migrate lenso legacy --scope examples/cli --source-base https://old.example.org --write --expected-plan "$(node -p "require('./reviewed.json').planRevision")"
cd migrated-lenso
docs check
docs build
```

Replace the example origin with your legacy site's actual origin. In a scoped migration, links to published routes outside the selected scope can continue to point there. Review the warnings and every skipped page before switching traffic. The plan exposes the candidate text, positions for configuration requiring attention, and a fingerprint of its inputs. The write publishes the reviewed files to a new folder. Install the Docs SDK packages used by your project if they are not already available to that folder.

The converter inspects the configuration without executing it. It retains supported authored Markdown/MDX, edition folders, the literal site title and dimension order. A literal collection loader returning entries with an ID, title, data and optional slug, description or dimensions can retain one shared template when the template returns literal Markdown or a string field from the entry's data. Review custom loaders, dynamic or typed configuration syntax outside the static grammar, nontrivial templates, entry overrides and framework plugins separately. A published snapshot can identify which affected routes to verify. The OpenAPI and TypeScript Sources can ingest the original source files once their bindings and output routes have been reviewed.
