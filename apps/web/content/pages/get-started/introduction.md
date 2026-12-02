---
description: "Publish documentation that people can browse and applications can read."
---

# Introduction

Start with a page in Markdown. Docs SDK gives that page a web address, a Markdown edition and an entry in a manifest. A person can follow its links in the browser. A support tool can read a single section from the same publication.

Choose how much of the system to use:

- **Docs Site** owns the website, including routing and layout. Publish static files or run its SSR server on a supported release. Start here for a handbook, product manual or developer site.
- **Docs Framework** lets an existing application own the route and layout. Use it to put reference material beside the feature it explains.
- **Docs SDK** lets a tool read or produce documentation without a website. Use it for offline help, package documentation and questions that need a source.

The installation guide uses the published 0.3.0 starter. The Framework and SDK guides also cover the current source tree. Check [release compatibility](/reference/compatibility/) before choosing a package.

[Set up your project with an agent](/get-started/quick-start/) or follow the [manual installation](/get-started/installation/).
