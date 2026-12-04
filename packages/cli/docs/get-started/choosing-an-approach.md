# Choosing an approach

**I need a documentation website.** Start with [Docs Site](installation.md). You provide the pages, the site builds navigation and search, and you choose [static hosting or the built-in SSR server](../site/deploy.md).

**My app already owns the URL and layout.** Use [Framework rendering](../framework/rendering.md) to connect published content to your host. Keep an existing router, authentication boundary or application shell. Add interactive islands only to sections that need them.

**I want to answer questions from a CLI, editor or service.** Start with [Reader](../sdk/reader.md). Give it a publication and a way to read its files. A host that consumes existing documents can skip the site renderer and authoring tools.

A team can use all three. For example, publish a manual with Site and let an editor extension read the same revision. Pick the smallest layer that delivers the first working result.

## Grow the project when you need to

| Level         | Start with                                                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Write**     | Add a Markdown page using the [quick start](quick-start.md). The Site builds navigation, search and a Markdown edition.                                             |
| **Customize** | Use the [appearance guide](../site/appearance.md) for theme changes, [navigation](../site/navigation.md) for structure and [editions](../site/editions.md) for locale or version.          |
| **Compose**   | Use [sources](../sdk/sources.md) to bring structured content into the project. Follow the [SDK concepts](concepts.md) for templates, collections, views and extensions. |
| **Build**     | Start with [Reader](../sdk/reader.md) for a CLI, editor or embedded help product. Use the [API index](../reference/api.md) when you need publication or semantic contracts.            |

These levels describe how much of the SDK a project uses. A small guide can stay at Write. A project can move up one level for a single feature and keep the rest of its pages as Markdown.
