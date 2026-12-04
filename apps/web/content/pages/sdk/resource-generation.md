---
dimensions: { locale: en }
description: "Capture source examples, schedule variant resources, and check what evidence an example actually carries."
---

# Generate and verify example resources

Use `defineExample` for a task readers should run, or discover existing examples with `examples` and `discover` from `@docs-sdk-dev/core/sources`. Give a preview a text projection that explains the operation when the browser runtime is absent. For related variants, use `groupExamples` and select through declared Context.

## Carry the original source

Use `source.file` for captured text and `source.module` for a project-owned module. When the interactive entry ships in a package, use `source.packageModule` with its exported subpath. Keep the browser entry and the example declaration separate. The host can show the captured source without activating the example.

## Plan a derivation

Use `defineDerivation` from `@docs-sdk-dev/core/resources` to name the authored inputs, target contexts and ordered transformation steps. A step declares the resource kind, input and output selectors, implementation version and any extra files it reads. A versioned validation step can confirm the target result before publication.

`createResourceResolver(project).explain(request)` reports the planned source, selected variant, step versions and dependencies. `createResourceRuntime` can materialize a reviewed plan. If an input revision changed, plan again. Handle incompatible, unavailable and ambiguous requests before execution. Use `resourceProvider(project)` to make selected targets and their provenance available to a publication.

## Build variants independently

A Build Profile describes how to turn a set of source inputs into browser entries and supporting artifacts. Use profiles when a variant needs its own compiler, runtime modules or styles. Keep variant conditions in Context and the publishing profile in the producer. A host selects the applicable resource and loads its dependency closure. See the [App Router profiles example](https://github.com/LioRael/docs-sdk/tree/main/examples/next) and [island scheduling](/framework/rendering/#schedule-island-resources).

Static markup can carry preview content before the runtime is ready. Preload retrieves resources, preparation resolves what activation needs, and activation mounts the actual example. Verify that leaving the article untouched does not run interaction-triggered code. Check that an authorized resource is available only through its allowed request path.

## Interpret verification evidence

Compile examples using the same package entry, language and options documented for readers. An example can carry its own verification receipt. Review the outcome and source revision that receipt records. A successful preview render does not establish that another framework's snippet type-checks. A green type check does not exercise focus, interactions or hydration. Use the production host and the relevant browser workflow for those claims.

## Resolve files and media for a Source [#resolve-files-and-media]

Use `createAssetResolver` from `@docs-sdk-dev/node/assets` in a producer. Discover local inputs with the Source context, then pass its captured `read` method. The resolver also accepts named external snapshots granted by the Source host, versioned generated inputs and HTTPS resources from the exact origins you enable.

```ts
import { createAssetResolver } from "@docs-sdk-dev/node/assets"
import type { SourceContext } from "@docs-sdk-dev/core/authoring"

export async function resolveCover(context: SourceContext) {

  const resolver = createAssetResolver({ read: context.read })
  return resolver.resolve(
    {
      id: "operations-cover",
      kind: "file",
      path: "assets/operations.png",
      mediaType: "image/png",
    },
    { signal: context.signal },
  )
}
```

Each asset uses a content-addressed path. Its metadata records source, input and output digests, byte size, media type and any transform version. Return the asset in the existing Source or provider output so publication records its dependency and applies your access policy. Set `access` on an asset to restrict delivery, and use the server only path for protected bytes. Keep authored private files outside `public/`.

Remote retrieval is off by default. Set `remoteOrigins` to exact HTTPS origins to opt in. The Node transport checks DNS addresses, pins the connection to a public address, refuses redirects and sends each request without credentials. The resolver enforces byte and time limits and checks declared media types against signatures. Pin `sha256` when upstream supplies an expected digest. The optional bounded `cacheBytes` cache reuses verified remote inputs with pins and versioned transform output. A trusted producer can supply an optional transform for resizing or conversion.

The Notion producer uses the same resolver when `assetOrigins` allows a signed attachment URL. Its snapshot keeps the captured bytes and stable content path. An `assetProxy` can instead supply an authenticated server URL for a private attachment.
