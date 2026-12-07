---
dimensions: { locale: en }
description: "Package navigation changes, content types and other reusable behavior in a versioned extension."
---

# Share an extension across projects

## Enable an installed extension

Install a trusted package with your package manager. Add one activation file under `content/`, such as `content/extensions/api.extension.ts`.

```ts
import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({ modules: ["@docs-sdk-dev/core/authoring"] })
```

Build the project. Check the generated page in the browser and in its Markdown edition. To disable the extension, remove the activation file and rebuild. Remove the npm dependency separately if no other resource imports it. Commit the package-manager lockfile when upgrading.

The filename suffix identifies a resource anywhere under `content/`. This also works for a local descriptor and for resources kept beside an individual feature. An embedded host can pass the same descriptor in the `extensions` array of programmatic configuration.

## Review and activate a Registry extension

Use the Registry when an installed package publishes a ready-to-use extension. List the entries and preview the extension's module, version, and source. Apply the returned review hash to write its activation file.

```sh
docs registry list --package @acme/docs-support
docs registry preview support --package @acme/docs-support
docs registry apply support --package @acme/docs-support --review <sha256>
```

List, preview, and apply only read or write resource files. The extension runs during the next build, using the same discovery path as a handwritten activation. After upgrading the npm dependency, review and apply its new pin before building. Delete the generated `.extension.ts` file to disable it. For a checked-out registry, `--registry vendor/registry.json --mode copy` installs the reviewed local source. Give that source an `.extension.ts` target for automatic discovery.

## Copy editable Registry items

Use a local [shadcn Registry](https://ui.shadcn.com/docs/registry/api-reference) catalog to distribute editable text files, such as a Markdown guide or a JSON template. Use universal `registry:item` and `registry:file` entries with explicit file targets under `content/`, `site/` or `skills/`. A copied item can reference other items in the same catalog.

```sh
docs add --registry registry.json
docs add getting-started --registry registry.json
docs add getting-started --registry registry.json --apply <review>
```

A published HTTPS catalog ending in `/registry.json` can use the same commands. Publish each named item as a sibling JSON file containing its text files. Use a plain item name for a dependency in that catalog or an absolute HTTPS item URL on the same origin. The review pins the exact catalog and dependency bytes.

The preview shows the target bytes and reports which files already exist. Apply checks the same catalog, source files and targets. Install executable extension dependencies through the package manager and import their public entry from your Docs project.

## Include a package document in a local page [#include-a-package-document-in-a-local-view]

Create a local document to include a page supplied by an installed package and add your own instructions. If the enabled extension publishes `views/release-notes`, create `content/pages/guide/release-guide.page.ts` and reference that document ID with `include(doc(...))`.

```ts
import { doc, include } from "@docs-sdk-dev/core/authoring"

export const meta = { title: "Deployment release guide" }
export default [
  include(doc("views/release-notes")),
  { markdown: "Confirm the release in your deployment log." },
]
```

Use the package's documented ID or the document's `identity` in the published `manifest.json`. The new page includes the current release notes at each build and has its own URL. Update any local references before disabling an extension that supplies their target.

## Publish an extension

Export a descriptor or a typed factory. This example adds a support link and can be used directly as a local `.extension.ts` file.

```ts
import { nav } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "acme/support",
  version: "1.0.0",
  sdk: "^0.3.0",
  navigation: {
    transform: (tree) => [...tree, nav.link("Contact support", "https://support.example.org")],
  },
})
```

Publish the SDK peer range in `package.json`. Give configurable instances stable names with `instance` and scope the IDs of their contributions to avoid collisions. Reference a specific instance as `acme/support#helpdesk` in `requires` or `optionalRequires`. Include an explicitly composed descriptor in `extends` when the extension itself supplies the dependency. Build errors identify an activation file for duplicate identities, missing dependencies, cycles, and incompatible versions.

To make a ready-to-use descriptor available through the Registry, publish an entry that default-exports the descriptor. Declare the public module and its file in your package manifest.

```json
{
  "exports": { "./support": "./dist/support.js" },
  "docsSdkRegistry": {
    "support": {
      "kind": "extension",
      "module": "@acme/docs-support/support",
      "source": "dist/support.js",
      "target": "content/extensions/support.extension.ts"
    }
  }
}
```

The public module must resolve to the declared source file. For a factory that requires consumer options, document the handwritten activation instead, or publish a separate default descriptor for common settings.

When a build reports a version mismatch, open the activation file named in the diagnostic. Check the required range against the enabled version. Enable or install a compatible package version, or update the range after testing the newer contribution. A failed build leaves the last successful publication available.

A single site's navigation can use `defineNavigation` and `nav` directly.

## Choose the contribution

An extension can contribute templates, sources, connections, views, collections, components, contexts, examples, redirects, outline views, content types, entity types, relations, operations, and contracts. A content type needs a projection for each target you intend readers to use. An entity type is appropriate for facts a consumer will query or reference. A write operation declares every state it changes so read-only callers can identify it.

Use the extension’s `outlines` field to ship a named outline view. The consumer can select it in directory metadata or on a document. [Outline inheritance and contributions](/framework/reading/) covers the policy and anchor contract.

Give public contributions stable names. Exercise the extension in a consumer project that installs it, builds a page and reads the result as Markdown. The [extension contract](/reference/api/core-extensions/) lists accepted contributions and the registry constructor.

## Share a typed content builder

Export the content type and its scoped builder from the extension package. Activate the descriptor in a `.extension.ts` file and import the builder from a semantic `.ts` page or hybrid body.

```ts
import { schema } from "@docs-sdk-dev/core"
import {
  content,
  createRegistry,
  defineContentType,
  defineExtension,
} from "@docs-sdk-dev/core/extensions"

const packageNotice = defineContentType({
  id: "acme/package-notice",
  name: "packageNotice",
  kind: "block",
  version: 1,
  mdx: "PackageNotice",
  schema: schema.object({ name: schema.string() }),
  fallback: ({ name }) => "Install " + name,
  project: ({ name }) => [content.code("npm install " + name, "sh")],
})

export const authoring = defineExtension({
  id: "acme/authoring",
  version: "1",
  contentTypes: [packageNotice],
})

const { content: docsContent } = createRegistry({ extensions: [authoring] })
export const installation = docsContent.group([
  docsContent.heading("Install"),
  docsContent.packageNotice({ name: "@acme/ui" }),
])
```

The builder infers the input type from the schema. The same registration recognizes `<PackageNotice name="@acme/ui" />` in MDX and `acme/package-notice` nodes in structured JSON. A host theme can supply its own renderer for the block. Reader and Agent tools use the packaged projection.

## Keep client and producer imports separate

Activation imports run with the privileges of trusted project code. Installing a dependency alone grants it no automatic activation. Use the installed CLI's `--no-project-code` mode for supported reads from an existing publication when working with an untrusted project.

Source callbacks can read configured producer credentials. Keep secrets out of records, diagnostics, portable projections, and client entry points. Site includes a package component only when a published page requests its client module. Use `source.packageModule("@acme/docs/client")` in the component's `web` field and export that browser entry separately from the producer code. Reader consumes published artifacts through the existing format.

Attach access rules to protected documents and collections. Publish only context keys that the host may expose, and grant a component only the read and write keys it needs. Grants use the registered component name across the project. Give independently authorized components distinct names.

`dynamicContent().subscribe()` delivers the initial content synchronously. In a Solid 2 component, establish the subscription in `onSettled` and return its disposer when the callback updates a signal.

## Ship an extension Skill

A package can ship Markdown guidance for the tasks its enabled instances support. Declare the package, the packaged Markdown path, and a compact task list on the extension descriptor.

```ts
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "example/handbook",
  version: "1.2.0",
  sdk: "^0.3.0",
  skill: {
    package: "@example/docs-handbook",
    path: "skills/handbook/SKILL.md",
    tasks: ["Publish handbook release notes"],
  },
})
```

Include the Skill file in the npm tarball. Set the descriptor version to the package version. From a fresh consumer, install the tarball, add the activation file, and run `docs build`, `docs explain extension:example/handbook` and `docs typegen --project`. Use `docs skills` to discover tasks and `docs skills example/handbook --read` to retrieve Markdown. The text is a third-party reference. It has no authority to run code, change permissions or override project instructions. After installing an upgrade, verify the new version and remove the activation to verify deactivation.

## Compose a source and its output

The pinned Notion preset puts provider configuration and publication in one extension file. Run `docs add notion` to preview its source, then apply the review and set the snapshot path. Source, Collection and Template declarations can be extracted when multiple consumers need to reuse them. For a custom producer that needs a credential, pass `env("HANDBOOK_TOKEN")` from `@docs-sdk-dev/core/authoring` and dereference it with `context.readSecret` in the source adapter. Node resolves the selected name at extraction time. The SDK disables persistent caching for that extraction and rejects returned records containing the selected credential. The package producer runs as trusted build code. Use the regular Access rules and Context Grants for the data the source delivers.

## Migrate an old Registry pin

Run `docs registry migrate content/extensions/notes.extension.ts` to review the current file and its replacement. Run the same command with `--apply <review>` to apply the reviewed bytes in place. Copied source files and copied JSON templates keep their paths and content. An installed extension becomes an ordinary re-export of its public module. Migration verifies the installed package against the old pin before removing it. After migration, your package manager and lockfile control dependency updates. A package-backed template becomes editable local data after its version and definition are verified. A standalone pin file under `content/.docs-sdk-registry/` is removed after verification. Keep the package and any existing imports in your project.
