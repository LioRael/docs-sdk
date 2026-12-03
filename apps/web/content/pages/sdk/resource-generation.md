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
