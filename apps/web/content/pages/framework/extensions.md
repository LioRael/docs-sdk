---
description: "Package navigation changes, content types and other reusable behavior in a versioned extension."
---

# Share an extension across projects

This guide uses the extension registry in the source distribution. Check your installed export map for `@docs-sdk-dev/core/extensions`.

An extension is useful when several projects need to install the same capability. For example, several product manuals might share a support link at the end of their navigation. Declare the transformation once.

```ts
import { nav } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { defineConfig } from "@docs-sdk-dev/site/config"

const support = defineExtension({
  id: "acme/support",
  version: "1",
  navigation: {
    transform: tree => [...tree, nav.link("Contact support", "https://support.example.org")],
  },
})

export default defineConfig({ extensions: [support] })
```

A single site's navigation can be configured directly with `defineNavigation` and `nav`. Use an extension when that behavior needs an owner, a version, or reuse.

## Choose the contribution

An extension can register content types, entity types, relations, operations, contracts or source collections. A content type needs a projection for each target you intend readers to use. An entity type is appropriate for facts a consumer will query or reference. A write operation declares every state it changes so read-only callers can identify it.

Give public contributions stable names. Exercise the extension in a consumer project that installs it, builds a page and reads the result as Markdown. The [extension contract](/reference/api/core-extensions/) lists accepted contributions and the registry constructor.
