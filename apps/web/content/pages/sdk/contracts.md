---
dimensions: { locale: en }
description: "Find stale derived content, invalid references and affected consumers before publication."
---

# Check contracts and change impact

Run `docs check` on the current project to check its semantic contracts. A finding identifies a rule and an entity, often with a source location. Fix that source first. For a generated component table, the right edit may be a JSDoc comment in the library.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  contracts: { "prop-has-description": { severity: "error" } },
})
```

Use an exception only when a particular entity has a documented reason to differ. Stale exceptions are reported. Unwaived contract errors fail the build.

Review a stale edition against all of its sources. [Content derivation](/site/editions/) explains how to verify and record the reviewed change without editing a revision digest.

## Review the effect of a change

After publishing a baseline, edit a source and run `docs impact`. The report compares semantic variants and follows dependencies to the affected pages. Look for removed routes, changed facts and consumers of shared sections. `docs check --changed` checks the affected scope when a compatible baseline exists.

Use `docs trace <entity-id>` for the evidence behind one fact. `docs diagnostics --json` returns located findings for tooling. A clean contract check covers the rules the project declares. Use [retrieval questions](/site/search/) to check whether readers can find the answer and a [deployment check](/site/deploy/) to verify the published bytes.
