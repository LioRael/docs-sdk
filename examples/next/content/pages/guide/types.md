---
order: 20
description: Show TypeScript types in code blocks rendered by Next.
---

# Types in code

![The release flow from writing to reading](/release-flow.svg)

The publication annotates this block with Twoslash when it is prepared, so the deployed server renders its types without running TypeScript.

```ts twoslash
interface Release {
  version: string
}
const latest: Release = { version: "1.0.0" }
const label = `v${latest.version}`
//    ^?
```
