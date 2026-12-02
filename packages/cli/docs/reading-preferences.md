# Reading preferences

Declare shared choices in `docs.config.ts` to let readers select the instructions that apply to their project.

```ts
export default defineConfig({
  preferences: {
    runtime: { values: ["node", "browser"] },
    packageManager: { values: ["npm", "pnpm", "bun"], default: "npm" },
  },
})
```

Use `<Tabs context="runtime">` with a matching `value` on each tab. Switch runtimes below, then open [Choose a Reader host](./reader-host.md) to use the same choice on another page.

* **node**

  In Node, open an installed documentation package with `openPackageDocs` from `@docs-sdk-dev/reader/node`.

* **browser**

  In the browser, pass a publication revision and an HTTP byte reader to `openDocs` from `@docs-sdk-dev/reader`.

The URL carries the choice as `?ctx.runtime=browser`. An internal link carries it to the next page, and sharing the URL restores it. Package manager links use `?pm=bun`. A dimension in the page's canonical route takes precedence over a reading preference. Choosing a preference does not create another document or change its identity.

Reader uses the declared defaults. Call `docs.withContext({ runtime: "browser" })` to select a value for document reads, searches and fact queries. The CLI accepts the same context through `docs context`, or reads the choices from a URL passed with `--page`.

## Bind a code example to a reading choice

Register a writable key and grant the built-in Tabs access to it. The same key can drive several tab groups. Set `url: false` for a choice that should stay in the current reading session.

```ts
import { value } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"
import { defineView } from "@docs-sdk-dev/core/authoring"

const manager = defineContextKey({
  id: "packageManager", default: "pnpm", values: ["pnpm", "npm"], writable: true, url: false,
})
const install = content.tabs({
  bind: value.bind(value.context(manager)),
  items: ({ context }) => context.options(manager).map(choice => ({
    value: choice, label: choice,
    content: content.code(value.compute("install", {
      manager: choice, package: value.data("packageName"),
    }), "sh"),
  })),
})
export default {
  site: { context: { keys: [manager], grants: { Tabs: { read: [manager.id], write: [manager.id] } } } },
  values: {
    data: { packageName: "@acme/button" },
    computed: {
      install: ({ args }) => ({
        value: args.manager + (args.manager === "npm" ? " install " : " add ") + args.package,
      }),
    },
  },
  views: [defineView({ id: "install", content: [install] })],
}
```

The producer resolves references nested in computation arguments, including entity fields and other computations. It escapes their projected values and records the inputs and provenance. Markdown and independent Readers see the command for the publication context. Interactive readers can change their choice and copy the selected command exactly.

The callback's `context.get(key)` and registered computations may read other declared keys in the Tabs grant. The producer pre-renders the branches actually needed for those finite string choices, with a limit of 512 panel projections per placement. Client state selects among the published panels. The browser receives no producer callbacks or credentials. Bound tabs fail compilation for an unknown, read-only, locked or ungranted target.

Both `items({ context, read })` and `content.dynamic(({ context, read }) => content.group([...]))` can call `read(value.entity(...))`, `read(value.data(...))`, `read(value.resource(...))`, `read(value.param(...))` or a registered computation. These calls contribute their dependencies and provenance to the artifact. A dynamic placement reads Context keys through the `Dynamic` read grant. Its published conditional branches update when the selected key changes. The existing `dynamic.read(controller, resolve?)` and `dynamic.subscribe(controller, publish, resolve?)` APIs also accept a host-provided value resolver when used outside the compiler.
