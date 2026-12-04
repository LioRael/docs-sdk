# Docs SDK Linker

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

Resolve a third-party guide for the software installed at a particular source directory. The host passes the names of the installed guide providers it trusts. Resolution reads package metadata and verifies each selected documentation release through the standalone Reader.

A recipe publisher declares an ordinary Docs SDK public export named `setup` in its release. In its software package's package.json it also declares the intent and applicability of that export:

```json
{
  "docsSdkIntegrations": [
    {
      "intent": "connect-database",
      "guide": "setup",
      "examples": ["middleware-demo"],
      "requires": {
        "router": { "version": "^2", "exports": ["middleware"] },
        "database": { "version": "~3.1" }
      }
    }
  ]
}
```

```js
import { resolveIntegration, compareIntegrationLocks } from "@docs-sdk-dev/linker"

const result = await resolveIntegration(process.cwd(), "connect-database", {
  providers: ["router-database-recipes"],
  context: { locale: "en" },
})
if (result.status === "exact") {
  console.log(result.guide.value.markdown)
  // Store result.lock as JSON to pin the inputs used for this guide.
}
```

The optional `examples` list names public exports from the guide provider. Each selected example includes its edition-specific content and the evidence recorded by that publication. A missing example or unsupported edition makes the recipe inapplicable. The recorded check identifies its original validator and environment. Call `assessFactCheck` before reusing that outcome in another environment.

An exact result includes a version for every required package, inventory pins for the documentation consulted, a digest of the selected recipe, and the context. Re-resolve at the same consumer location and compare the old and new locks with `compareIntegrationLocks` before accepting an update. Missing and incompatible requirements produce local diagnostics in `gaps`. Multiple matches return `ambiguous`. Hosts explicitly authorize remote publication directories using `remoteBases`. Package versions use npm semver ranges, including its default prerelease matching rules.

For a project-level JSON lock, use `captureDocumentationLock(directory, {packages, intents, overlays}, options)` from `@docs-sdk-dev/linker/lock`. Pass the named overlays' current receipts from `composeOverlays`. The host chooses the filename and persists a successful result. Before using the knowledge, call `verifyDocumentationLock` with the saved lock and the same host-selected inputs. A changed package, guide or overlay blocks the verified result. The host can review the reported differences and deliberately replace the lock.
