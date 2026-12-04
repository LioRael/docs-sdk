---
dimensions: { locale: en }
description: "Choose who owns the route, the rendering and the publication."
---

# Choosing an approach

**I need a documentation website.** Start with [Docs Site](/get-started/installation/). You provide the pages, the site builds navigation and search, and you choose [static hosting or the built-in SSR server](/site/deploy/).

**My app already owns the URL and layout.** Use [Framework rendering](/framework/rendering/) to connect published content to your host. Keep an existing router, authentication boundary or application shell. Add interactive islands only to sections that need them.

**I want to answer questions from a CLI, editor or service.** Start with [Reader](/sdk/reader/). Give it a publication and a way to read its files. A host that consumes existing documents can skip the site renderer and authoring tools.

A team can use all three. For example, publish a manual with Site and let an editor extension read the same revision. Pick the smallest layer that delivers the first working result.
