# Docs SDK Blood provider

Generate API pages from a Blood library, application, workspace or standard library. The compiler runs only when you capture a snapshot. Commit the JSON so your documentation build can run without Blood.

## Document a project

Install `@docs-sdk-dev/blood` in a Docs SDK project. Use Node 22.12 or newer and put `blood` on your path. The capture command has been tested with Blood 0.0.25.

```sh
npm install @docs-sdk-dev/blood
npx docs-blood --cwd ../my-package --out content/api/package.json
```

Register the snapshot in `docs.config.ts`. Keep hand-written guides in `content/pages`. The Reference layout applies only to the selected scope.

```ts
import { bloodReference } from "@docs-sdk-dev/blood"

export default {
  site: {
    title: "My library",
    theme: { referenceScopes: ["api"], referenceStyle: "islands", guideSidebar: true },
  },
  collections: [bloodReference({ id: "library", scope: "api", input: "content/api/package.json" })],
}
```

Run `npx docs check` and `npx docs build`. Each namespace becomes a page with an anchor for each declaration. Use `groupBy: "file"` for a multi-file application where the files belong to one namespace. Use separate scopes for unrelated packages with overlapping names.

## Choose what to include

The compiler can return the entire workspace even when invoked in a member directory. Start from the workspace root and select members by their workspace-relative paths.

```sh
npx docs-blood --cwd ../monorepo --directory pkg/regex --out content/api/regex.json
npx docs-blood --cwd ../app --namespace app --exclude-namespace app.internal --explicit-public-only --out content/api/app.json
```

- Repeat `--directory` or `--namespace` to include several paths or namespaces. Namespace matching respects dots. `app.net` includes `app.net.Client` and leaves out `app.network`.
- By default, the provider follows compiler visibility. Blood may mark declarations without an explicit `pub` as package-visible. Use `--explicit-public-only` to require `pub` on project declarations. Trait and service operations inherit their owner's visibility. Review the snapshot before publishing comments.
- The same filters are available on `bloodReference` as `directories`, `namespaces`, `excludeNamespaces` and `explicitPublicOnly`. Filtering during capture also removes excluded records from the file.
- Resolve project dependencies with Blood before capture. A refused workspace, skipped inputs, an empty selection or ambiguous names fail capture. The provider never fetches dependencies or runs the application.

## Document the standard library

Use `--stdlib` to read `share/skill/std.sig` beside the installed Blood executable. If you use a toolchain shim, pass the matching file explicitly with `--signatures path/to/std.sig`. The release index supplies the named `std.*` declarations, including operations absent from `blood map`. The compiler supplies their documentation and source paths.

```sh
npx docs-blood --stdlib --expect-version 0.0.25 --out content/api/std.json
```

Register the result with `bloodReference({ id: "stdlib", scope: "std", input: "content/api/std.json" })`. To publish only text utilities, add `namespaces: ["std.text"]`. The index has no compiler version field. Pin its revision alongside the compiler. `--expect-version` checks the executable only. `--compiler` selects a binary, `--cwd` sets the input directory and `--out` resolves from your shell's working directory. Omit `--out` for JSON on stdout.

Check `unresolved` in the snapshot for indexed declarations without a matching compiler record. Their signatures remain available. A declaration without an upstream comment has no generated description. The index omits explicit `pub` modifiers, so leave `explicitPublicOnly` off for it.

## Reuse captured data

- A `.sig` input works directly for offline signature-only pages. A saved `blood map --json --sig --docs` response also works as JSON. Raw maps have shorter comments and may omit members and operations.
- `captureBlood(options)` from `@docs-sdk-dev/blood/capture` runs the compiler synchronously in Node. Pass `cwd` for projects or `stdlib: true` for the installed standard library. Use `expectVersion` to check the compiler. Only run capture on trusted projects with a trusted compiler.
- `extractBlood(read, input, options)` returns grouped modules. `bloodAnchors(module)` returns a map of symbol names to HTML anchors. `bloodEntities(module, { scope })` returns a module, its symbols and their containment relations. `blood(input, options)` and `bloodTemplate()` expose the collection's source and template for custom layouts. `entityScope` overrides the default collection scope for entity IDs.
