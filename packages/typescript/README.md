# Docs SDK TypeScript Provider

`@docs-sdk-dev/typescript` reads TypeScript source and returns component facts and semantic entities for Docs SDK. It depends on Core and the TypeScript compiler only, not on a web framework, so React, Solid or non-web hosts can use it.

```ts
import { componentEntities, extractComponent } from "@docs-sdk-dev/typescript"

const component = await extractComponent(read, { source: "src/button.tsx", export: "Button" })
const { entities, ids } = componentEntities(component, {
  id: "component:components/button",
  context: { version: "v2" },
})
```

`extractComponent` supports an exported component written as `function X(props: P)`, `const X = (props: P) => …` (or a `function` expression), or `const X: Component<P> = …`, exported directly or with `export { X }`. `P` is an interface or an object type alias declared in the same file; props from local interfaces it extends come first, and bases from other modules are not read. Method signatures (`onPress(event: Event): void`) are props typed as the matching function type, and quoted names (`"aria-label"`) read as their text. It returns props in declaration order with type text, required flag, JSDoc description (inline tags such as `{@link X}` kept as written), `default` from a `@default` or `@defaultValue` tag, `deprecated` (the tag's message) from a `@deprecated` tag, and 1-based line ranges. `default` and `deprecated` are absent when the tags are. Any other shape fails with `DOCS_COMPONENT_PROPS`.

`componentEntities` produces a `symbol`, a `component` derived from it, and one `prop` per prop, each with file revision, line range and extractor provenance. Attach them to a collection entry's `entities` and reference them with `derivedFrom` from template fragments.

## Extract from a TypeScript project

When a language service or build already owns a checked TypeScript Program, pass it to `extractProgramComponent`. This uses its module resolution, re-exports, imported properties and inherited declarations. The host maps each contributing SourceFile to a stable ID and revision for those bytes.

If a prop combines declarations from multiple sources, such as members of an intersection, `componentEntities` cites each declaration in the prop's provenance. The prop fact uses the effective type resolved by the TypeChecker.

```ts
import { componentEntities, extractProgramComponent } from "@docs-sdk-dev/typescript"
import { buildSemanticIndex } from "@docs-sdk-dev/core"

const action = extractProgramComponent(
  program,
  { source: "src/public.ts", export: "Action" },
  (file) => ({
    source: projectRelativePath(file.fileName),
    revision: digest(file.text),
  }),
)
const { entities } = componentEntities(action, { id: "component:ui/action" })
const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
```

The entry point reads one named export. Its callable signature accepts zero or one parameter. Each prop retains its own declaration file, revision and line range. Overloads, union props and index signatures produce `DOCS_COMPONENT_PROPS`. Package export discovery and project diagnostics belong to the host in this version.

When source files come from a pinned Git tree, return their `git` provenance from the source reader or the Program’s `locate` callback. A symbol and component cite their implementation file. A prop cites its own declaration file, so a locally owned inherited prop can appear alongside props from an upstream component.

A browser editor can load the provider when the user selects a TSX file. Supply the file name as `source` and return its text and revision from the reader. The browser bundle includes the TypeScript compiler, so load it on demand.

```ts
const { extractComponent, componentEntities } = await import("@docs-sdk-dev/typescript")
const component = await extractComponent(async () => ({ text: await file.text(), revision }), {
  source: file.name,
  export: "Badge",
})
const { entities } = componentEntities(component, { id: "component:editor/badge" })
```

Here `file` is a browser `File` and `revision` is the SHA-256 of its original bytes. Each prop entity carries its declaration range and extractor version.

### Discover public components

Use `components({ packageJson: "package.json" })` to follow a package's public exports. For source barrels, supply `entry` as a path, multiple paths or a glob such as `packages/*/src/index.tsx`. Globs support `exclude`. The CLI resolves installed declaration files and TypeScript's standard library without executing application modules. A prop introduced by an imported type retains its declaration path, line range and source revision.

The scanner recognizes JSX-returning functions, inline React `memo` and `forwardRef` callbacks, namespace exports and `Object.assign(Root, { Icon })` compound components. The latter publishes `Group` and `Group.Icon` under their distinct public names when exported as `Group`. Provide `onUncertain` to collect unclassified uppercase callable exports, or supply `classify`, `select`, `filter` and `map` to define the project's component policy and stable identities.

A component reference can select declared properties with `components({ entry, select: ["Button"], props: { Button: ["onClick"] } })`. This supports design-system components with open attributes or a union that declares the selected property in every member. Each selected property retains its actual type, source range and digest. A missing property fails extraction. Omit `props` to keep complete object-property extraction.

## Public declaration reference

Default-export `sdkReference()` from a resource such as `content/extensions/sdk.extension.ts`. The preset groups declarations from an installed entry into one page. Install each package you want to document in the consumer first.

```ts
import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({
  modules: {
    "@example/client": { title: "Client", exports: ["createClient", "ClientOptions"] },
    "@example/client/server": { id: "server", title: "Server" },
  },
})
```

Use an array of specifiers to include every export, or pass `entry: "src/index.ts"` for one page per declaration from your project source. The installed-package form follows public TypeScript export conditions, records declaration and re-export locations, and retains complete overloads in the published symbol facts. Supply a template to customize the module pages while keeping those facts.

For an SDK with many entry points, pass `packages: ["@example/client"]` instead
of listing every subpath. The preset reads typed, concrete exports from the
installed packages without importing their runtime code. Routes use the unscoped
package name and subpath (for example, `client-server`). Use `modules` for
individual titles or stable IDs, or set an entry to `false` when a separate
guide covers it. Asset entries without exported declarations and
`./internal/*` entries are not documented automatically. Use the explicit
`modules` form for entry points exposed through wildcard exports.
