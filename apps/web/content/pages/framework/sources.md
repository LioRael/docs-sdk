---
dimensions: { locale: en }
description: "Use a Source to read existing records, then place them in a collection or a filtered view."
---

# Bring existing content into a publication

Site discovers Markdown under `content/pages` automatically. Use the Core authoring API to collect files from another directory.

If a team already writes a handbook in Markdown, leave those files where the team maintains them. Add a collection in `content/collections/handbook.collection.ts` to discover the files from the project snapshot.

```ts title="content/collections/handbook.collection.ts"
import { defineCollection, files } from "@docs-sdk-dev/core/authoring"

export default defineCollection({
  from: files("handbook/**/*.md", { exclude: ["handbook/drafts/**"] }),
})
```

The collection gets its ID and scope from `handbook.collection.ts`. Each matching file supplies a document. Its title, body and frontmatter are already sufficient to publish it. A collection describes which records belong together. A view can filter, sort and group those records for a different audience without changing their source identities.

## Filter a discovered collection

Import the collection directly into a view. Save this as `content/views/featured.view.ts`. The imported source supplies the allowed filter and sort fields.

```ts title="content/views/featured.view.ts"
import { defineView } from "@docs-sdk-dev/core/authoring"
import handbook from "../collections/handbook.collection.js"

export default defineView({
  from: handbook,
  where: { title: "Start" },
  route: "/featured/",
})
```

Neither module needs an explicit ID. Put related files under one feature directory if that is easier to maintain. For example, `content/handbook/featured.view.ts` has the qualified ID `handbook/featured`. A composed view with that ID and no custom route publishes at `/views/handbook/featured/`. Add an explicit ID when you want to keep it after moving the resource, or when a programmatic host has no file path to infer it from. Importing a discovered definition into an extension or programmatic configuration reuses the same resource.

## List documents already in the project

Put a query view beside the documents it lists. Use `query.documents` for the compiled document inventory and `files` for a separate body of source files. The view receives each visible edition's title, description, metadata and canonical route. Public queries omit documents that anonymous readers cannot open.

```ts title="content/guide/catalog.view.ts"
import { defineView, query } from "@docs-sdk-dev/core/authoring"

export default defineView({
  from: query.documents({ scope: "guide", recursive: true }),
  title: "Guide catalog",
  sortBy: "title",
  groupBy: "group",
  route: "/guide/catalog/",
})
```

## Choose an adapter

Use the TypeScript adapter to discover exports from a library entry, or the OpenAPI adapter to read a service description. Both can create documentation from the same artifacts that ship to consumers. For external content such as Notion, establish the connection on the producer, restrict the records eligible for publication, and give the build a reproducible input. Credentials belong in the build environment. Share typed connection settings between sources by exporting `defineConnection({ ... })` from a `.connection.ts` file and importing it in the source modules. A connection declaration can carry options for an adapter. I/O happens when the adapter runs.

Use `defineSource` for a format the existing adapters cannot read. Split discovery from extraction when enumerating records is cheaper than reading them. Return stable IDs that survive title changes. Track the files and revisions on which each record depends so changes can invalidate the right pages. The [authoring declarations](/reference/api/core-authoring/) describe the capture context and collection options.

## Pin a source from an installed package

When a registry package owns the source implementation, import it through the package's public entry point. Run `docs add source <name> --package <package> --mode package` to inspect its binding. Apply the review digest with `--apply <review>` and commit the binding under `content/.docs-sdk-registry/` alongside the package-manager lockfile. The build checks the installed entry against the recorded source.

After upgrading the package, use `docs upgrade source <name> --package <package> --mode package` to inspect the source and dependency changes before applying the new digest. A team that wants to edit the resource locally can choose copy mode instead.
