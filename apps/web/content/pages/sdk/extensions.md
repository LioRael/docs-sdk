---
dimensions: { locale: en }
description: "Choose an extension contribution, preserve projection and import boundaries, and verify a versioned installation."
---

# Extend the compiler and publication

An Extension packages related capabilities under a versioned ID. Start with a local resource. Extract an Extension when several projects should install and enable the same schema, Source, Template, View, projection or other supported contribution.

```ts title="content/extensions/retention.extension.ts"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import template from "../templates/retention.template.js"

export default defineExtension({
  id: "operations/retention",
  version: "1.0.0",
  templates: [template],
})
```

```ts title="content/templates/retention.template.ts"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate<{ days: number }>({
  sections: {
    retention: { title: "Retention", content: ({ data }) => `Keep backups for ${data.days} days.` },
  },
})
```

Use [the extension publishing guide](/framework/extensions/) for a complete resource package, including local consumption, Registry activation and a shipped Skill. An installed dependency becomes an executable contribution only when configuration enables it. Pin what you review and use Registry preview and apply to update the binding.

## Preserve each target's contract

For a custom content type, supply its schema and projections where the content needs to survive. Use `defineProjectionTarget` for an extra output that the consumer can actually load. Keep a browser module separate from its producer declaration. A Markdown projection and a stable anchor give readers and agents a useful view before interactive code loads.

Custom source adapters should read from captured inputs. Providers can declare emitted kinds and entity types so the compiler can validate new and cached output alike. For computed assets, declare a derivation with `defineDerivation` and include it through `resourceProvider`. See [resource generation](/sdk/resource-generation/) for build profiles and example evidence.

## Track a dependency on an extension source

Emit a stable entity ID and a revision-sensitive payload for each captured source that a document needs to follow. Give a generated Collection entry a `derivedFrom` declaration the same way you would give one to an authored page. Reference a published document with its document ID, or use `{ entity: "record:operations/retention", context: { product: "backup" } }` when a Provider emits the referenced fact. Enable the Extension and capture its inputs before validating the consumer project.

Use the generated relation to investigate changes or [review a dependent edition](/site/editions/). Provenance identifies the input location, while the derivation relationship identifies which documents need review when that entity changes.

For preference storage, register a [persistence adapter](/sdk/persistence/#register-an-adapter). Site loads the extension's declared runtime module. A custom host can pass the registry's persistence contributions into its own runtime.

## Verify an upgrade

Pack the extension and install it from a different project. Confirm that the consumer can build with the public entry, locate its projections, and discover the extension Skill when it is enabled. Upgrade to a second version and inspect the review before applying it. Test the disabled case as well, especially for resources introducing a new content type.
