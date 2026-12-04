# Publish and read a component library

These files form a small consumer project. Create a package manifest with a name, a version and `"type": "module"`. Install the Docs SDK TypeScript provider, Core, CLI and Reader. The repository test runs the files below directly from this guide.

### src/index.ts

```ts
export function Button(props: { label: string }) {
  return props.label
}
```

### docs.config.ts

```ts
import { defineCollection, extendTemplate } from "@docs-sdk-dev/core/authoring"
import { components, componentTemplate } from "@docs-sdk-dev/typescript"

const template = extendTemplate(componentTemplate(), {
  source: "docs.config.ts",
  sections: [
    { id: "accessibility", build: () => ({ markdown: "Give the button a descriptive label." }) },
  ],
})

export default {
  collections: [
    defineCollection({
      id: "components",
      from: components({ entry: "src/index.ts", select: ["Button"] }),
      template,
    }),
  ],
}
```

### content/pages/guide/start.mdx

```mdx
# Start

<Include ref="components/button" section="accessibility" />
```

### content/documentation.module.ts

```ts
import { defineModule, doc } from "@docs-sdk-dev/core/authoring"

export default defineModule({
  exports: { start: doc("guide/start"), button: doc("components/button") },
})
```

### read.mjs

```js
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const project = process.cwd()
const publication = await publishDocumentation({ root: project, output: join(project, "dist") })
const reader = await openDocs({
  revision: publication.inventoryRevision,
  host: {
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    readBytes: (path) => readFile(join(publication.directory, path)),
  },
})
const [start, button] = await reader.compose(["guide/start", "components/button"])
if (start.status !== "exact" || button.status !== "exact")
  throw Error("Expected both public documents.")
console.log(start.value.markdown)
console.log(button.value.markdown)
```

Run `node read.mjs` from the project directory. Both outputs contain the accessibility guidance. The component page also lists the extracted label property. For consumer fixtures covering edition-specific reads, scoped references and independently installed dependencies, see the source-line index in `docs/design-audit/experience.md`.
