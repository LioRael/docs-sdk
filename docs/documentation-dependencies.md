# Publish documentation with a software release

A software package can advertise version-specific documentation through an optional `docsSdk` field. This field is a Docs SDK convention. Package managers install software normally. The producer requires the CLI. Consumers of already-published data need only the Reader, or an implementation of the JSON and SHA-256 contracts.

## Produce a module

Write Markdown under `content/pages/<scope>/<id>.md`. The producer uses the package name and version captured from the same source tree. A module export names a page, one section, or one semantic entity. Public names survive internal page and file moves.

```js
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const release = await publishDocumentation({
  root: "/workspace/widgets",
  output: "/workspace/widgets-docs/docs",
  exports: {
    gettingStarted: { scope: "guide", id: "installation" },
    options: { scope: "guide", id: "installation", section: "options" },
    buttonProps: { entity: "component:Button" },
  },
})
console.log(release.inventoryRevision)
```

The producer checks semantic diagnostics and configured contracts. The portable release contains only the exported documents or sections, named semantic facts, the relations between those facts, and their associated metadata and provenance. It includes source paths from that provenance. Review the selected data before distribution. Interactive runtime code, media assets, and Web output are outside this format. A Markdown link to another site page still refers to that site's route.

Each immutable directory contains `artifacts.json`, `manifest.json`, `module.json` and the data they name. An identical release reuses the existing directory after verification. `compareDocumentExports(previous, next)` reports a removed public name, narrowing a page to a section, or a changed export kind. Compatibility of the exported facts and the availability of individual editions require separate checks.

## Distribute

For a sidecar, include `docs/<inventoryRevision>/` in a pure-data npm package (e.g. `@acme/widgets-docs`). Consumers install the desired sidecar explicitly. Place this declaration in the **software** package's package.json before packing it:

```json
{
  "docsSdk": {
    "schemaVersion": 1,
    "distribution": "sidecar",
    "package": "@acme/widgets-docs",
    "inventoryRevision": "<64 lowercase SHA-256 hex digits>"
  }
}
```

For embedded delivery, put the same directory in the software package and use `"distribution": "embedded"`. For remote delivery, serve the immutable directory at `<base>/<inventoryRevision>/` and declare `"distribution": "remote", "base": "https://docs.example.com/widgets/"`. The software needs no runtime dependencies for any mode.

## Read from the consuming app

```js
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

const module = await discoverDocumentation("/workspace/apps/editor", "@acme/widgets", {
  projectRoot: "/workspace",
  remoteBases: ["https://docs.example.com/widgets/"],
})
if (module.status === "opened") {
  const guide = await module.readExport("gettingStarted", { locale: "en" })
  if (guide.status === "exact" && guide.kind === "markdown")
    console.log(guide.value.markdown, guide.value.provenance)
}
```

The Node adapter resolves physical node_modules installs and workspace symlinks, beginning at the supplied app directory. A host can confine local reads to a project root. Remote reads require explicit permission for an exact base directory and never follow redirects. The declared SHA-256 pins the inventory; each fetched artifact is checked against it. Package identity and software version must match the pinned module. Yarn Plug'n'Play virtual installs would require a different discovery adapter.

Browser and other hosts can call `openDocumentModule(inventoryRevision, { name, version }, { readBytes, sha256 })` from `@docs-sdk-dev/reader` with their own transport. Authorization belongs to the host. An unknown name, unsupported context, or ambiguous context yields an explicit status. A successful read identifies the exact export, release, software and content source.

Run `node --import tsx --test tests/documentation-dependency.test.ts` after building packages to reproduce sidecar and HTTP imports across two installations and an offline npm tarball installation.
