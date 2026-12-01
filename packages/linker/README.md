# Docs SDK Linker

Resolve a third-party guide for the software installed at a particular source directory. The host passes the names of the installed guide providers it trusts. Resolution reads package metadata and verifies each selected documentation release through the standalone Reader.

A recipe publisher declares an ordinary Docs SDK public export named `setup` in its release. In its software package's package.json it also declares the intent and applicability of that export:

```json
{
  "docsSdkIntegrations": [{
    "intent": "connect-database",
    "guide": "setup",
    "requires": {
      "router": { "version": "^2", "exports": ["middleware"] },
      "database": { "version": "~3.1" }
    }
  }]
}
```

```js
import { resolveIntegration, compareIntegrationLocks } from "@docs-sdk-dev/linker"

const result = await resolveIntegration(process.cwd(), "connect-database", {
  providers: ["router-database-recipes"],
  context: { locale: "en" }
})
if (result.status === "exact") {
  console.log(result.guide.value.markdown)
  // Store result.lock as JSON to pin the inputs used for this guide.
}
```

An exact result includes a version for every required package, inventory pins for the documentation consulted, a digest of the selected recipe, and the context. Re-resolve at the same consumer location and compare the old and new locks with `compareIntegrationLocks` before accepting an update. Missing and incompatible requirements produce local diagnostics in `gaps`. Multiple matches return `ambiguous`. Hosts explicitly authorize remote publication directories using `remoteBases`. Package versions use npm semver ranges, including its default prerelease matching rules.
