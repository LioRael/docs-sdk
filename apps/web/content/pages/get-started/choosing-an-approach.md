---
dimensions: { locale: en }
description: "Choose a Site, Framework or Reader integration based on who handles routing, layout and rendering in your app."
---

# Choosing an approach

**I need a documentation website.** Start with [Docs Site](/get-started/installation/). You provide the pages, the site builds navigation and search, and you choose [static hosting or the built-in SSR server](/site/deploy/).

**My app already owns the URL and layout.** Use [Framework rendering](/framework/rendering/) to connect published content to your host. Keep an existing router, authentication boundary or application shell. Add interactive islands only to sections that need them.

**I want to answer questions from a CLI, editor or service.** Start with [Reader](/sdk/reader/). Give it a publication and a way to read its files. A host that consumes existing documents can skip the site renderer and authoring tools.

A team can use all three. For example, publish a manual with Site and let an editor extension read the same revision. Pick the smallest layer that delivers the first working result.

## Grow the project when you need to

| Level         | Start with                                                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Write**     | Add a Markdown page using the [quick start](/get-started/quick-start/). The Site builds navigation, search and a Markdown edition.                                             |
| **Customize** | Use the [appearance guide](/site/appearance/) for theme changes, [navigation](/site/navigation/) for structure and [editions](/site/editions/) for locale or version.          |
| **Compose**   | Use [sources](/sdk/sources/) to bring structured content into the project. Follow the [SDK concepts](/get-started/concepts/) for templates, collections, views and extensions. |
| **Build**     | Start with [Reader](/sdk/reader/) for a CLI, editor or embedded help product. Use the [API index](/reference/api/) when you need publication or semantic contracts.            |

These levels describe how much of the SDK a project uses. A small guide can stay at Write. A project can move up one level for a single feature and keep the rest of its pages as Markdown.
