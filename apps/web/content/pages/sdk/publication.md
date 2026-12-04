---
dimensions: { locale: en }
description: "Export a portable publication, declare its public documents, and resolve them from a consumer."
---

# Publish documentation as a dependency

A package can ship a document interface without shipping its website. Expose named exports in `content/documentation.module.ts` so consumers can refer to a supported entry even after its internal files move.

```ts
import { defineModule, doc } from "@docs-sdk-dev/core/authoring"

export default defineModule({
  exports: { installation: doc("cli/install") },
})
```

Run `docs module publish` from the producer project and retain the reported revision. Wire the package's documentation declaration to the version and artifacts it actually distributes. Verify it from a separate, installed consumer. Workspace access alone can hide missing files in the npm tarball.

## Select delivery targets

For a portable build, choose Markdown and semantic output in `docs.config.ts`.

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: definePublication({
    targets: [publish.markdown(), publish.semantic()],
  }),
})
```

Add `publish.search()` for a searchable portable publication. The artifact inventory, manifest, dependency records and contract results travel with the content. A full Site build also emits HTML and web assets.

## Resolve a package export

From the consumer, use `docs context --package <name> --export installation`. Resolve from the directory that imports the package, especially in a monorepo with multiple versions. Missing documentation, a conflicting software version and an unknown export are different conditions. For multi-package integrations, the [Linker](/reference/api/linker/) resolves public promises and can compare the resulting locks before an upgrade.

## Inspect the artifact inventory

The build receipt identifies the inventory revision. The inventory records artifact paths and digests. The manifest identifies document editions, semantic shards, projection targets and search data. Move an entire revision together. A manifest from one revision cannot verify paths downloaded from another.

| Target     | Output to verify                                                                         |
| ---------- | ---------------------------------------------------------------------------------------- |
| `web`      | HTML routes, redirect pages and rendered assets. Enables the search target as well.      |
| `markdown` | Portable pages and section text, including supported projections of interactive content. |
| `semantic` | Context variants, entities, relations and source evidence.                               |
| `search`   | Indexed sections and the published query data.                                           |

Markdown and semantic output are included even when a custom target is selected. Add a versioned adapter with `publish.custom({ id, version, requires, deliver })` for an additional delivery format. The host provides the manifest and a Markdown read for a selected document and section. Adapter output is written under `delivery/<id>/`. Keep it deterministic and build only from the audience's allowed publication.

## Select a module distribution

Use `embedded` to ship the immutable docs directory in the software package. Use `sidecar` to distribute the same revision in a separate package the consumer installs explicitly. Use `remote` to serve an immutable directory identified by its revision under a configured base URL. In each case record the version's inventory digest in the software package's `docsSdk` declaration.

After packing, resolve the exported guide from a consumer with that software version. Observe whether missing bytes fail verification and whether an absent public name returns a distinct result. See [Linker](/sdk/linker/) for review across installed versions.

## Publish a versioned Skill [#publish-a-skill]

The Skill examples require a distribution with `publish.skills()` and the standalone Reader’s `skills` entry. [Package compatibility](/reference/compatibility/)

Use `publish.skills()` when a build must deliver versioned agent instructions alongside selected documentation. Put a package name and version in the project manifest, and add a delivery target to `docs.config.ts`.

```ts title="docs.config.ts"
import { defineConfig, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: {
    targets: [
      publish.skills([
        {
          name: "garden-guide",
          description: "Maintain the garden watering schedule.",
          instructions: "Read the watering reference before changing the schedule.",
          references: [
            {
              name: "watering",
              document: { scope: "guide", id: "water" },
              section: "body",
            },
          ],
        },
      ]),
    ],
  },
})
```

Add `content/pages/guide/water.md` with a title and a body, then build. The Skill appears under `delivery/skills/garden-guide/`, with `SKILL.md`, `references/watering.md`, and `receipt.json`. Select the exact identity dimensions if the page has editions. Omit `section` to include the whole page. A missing edition or section fails delivery. The receipt pins the package, publication, instructions, and each reference's origin and digest. Git installations via the Skills CLI discover Skill directories in the repository checkout.

## Review updates to an installed Skill [#review-skill-updates]

Use `reviewSkillUpdate` from `@docs-sdk-dev/reader/skills` with a Skill name, two independently pinned Readers from `openPinnedReader`, and the local installation's file access and SHA-256. The local `read` callback returns `undefined` for a missing file and propagates other errors.

Inspect `changes` before writing files. `current` already matches the candidate. `add`, `update`, and `remove` describe the changes needed for files that match the baseline. A `local-change` differs from both releases and needs review. Check `hasLocalChanges` before applying the candidate. The host owns file changes and the decision to retain or merge local edits.

## Compile and publish without a CLI [#compile-a-portable-publication]

Use Core and a pinned Reader when your application owns its build and storage. Install `@docs-sdk-dev/core`, then create `install.md` next to this script with the text `Install the tools before starting.`. Run `node publish.mjs` if the installed Core provides `@docs-sdk-dev/core/reader`. In a workspace that ships the standalone Reader, use `node publish.mjs @docs-sdk-dev/reader`.

```js title="publish.mjs"
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import {
  canonicalJson,
  createCompiler,
  createManifest,
  documentMarkdown,
  sectionMarkdown,
} from "@docs-sdk-dev/core"

const readerEntry = process.argv[2] ?? "@docs-sdk-dev/core/reader"
const { openPinnedReader } = await import(readerEntry)
/** @param {string | Uint8Array} bytes */
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
const identity = { scope: "guide", id: "install" }

const compiler = createCompiler(async (path) => {
  const text = await readFile(path, "utf8")
  return { text, revision: sha256(text) }
})
const document = await compiler.page({ ...identity, title: "Install", file: "install.md" })
const manifest = createManifest([document], sha256(canonicalJson(document)))
const [page] = manifest.documents
const artifacts = new Map([
  ["manifest.json", canonicalJson(manifest) + "\n"],
  [page.markdown, documentMarkdown(document)],
])
for (const [index, entry] of page.sections.entries()) {
  artifacts.set(entry.markdown, sectionMarkdown(document.sections[index]))
}
const inventory =
  canonicalJson({
    schemaVersion: 1,
    buildRevision: manifest.buildRevision,
    files: Object.fromEntries(
      [...artifacts].map(([path, text]) => [
        path,
        { sha256: sha256(text), bytes: Buffer.byteLength(text) },
      ]),
    ),
  }) + "\n"

const directory = "dist/portable"
for (const [path, text] of artifacts) {
  const file = join(directory, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, text)
}
await writeFile(join(directory, "artifacts.json"), inventory)
const revision = sha256(inventory)
const { reader } = await openPinnedReader(revision, {
  readBytes: (/** @type {string} */ path) => readFile(join(directory, path)),
  sha256,
})
const result = await reader.read(identity, "body")
if (!result) throw new Error("Expected the installation section.")
console.log(revision, result.markdown)
```

The script writes the page, its section, and a manifest into one local directory. It hashes the UTF-8 bytes in `artifacts.json`, then opens the result through the published Reader and prints the verified section. Retain the printed inventory SHA-256 separately for the consumer. This minimal delivery is for static Markdown. For concurrent publishing or multiple releases, use a fresh directory per revision and expose it only after verification. Add semantic shards or search only when your consumer needs those capabilities.
