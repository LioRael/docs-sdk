---
dimensions: { locale: en }
description: "Compose article, navigation and reading regions while keeping routes and sessions in your application."
---

# Build a documentation layout

Resolve a document on the server, then compose its title, content and navigation around the layout your application already uses. Start with [the host setup](/framework/hosts/). Keep a normal anchor for every document destination so a direct request, browser back and a pre-hydration click all work.

## Attach an outline

Use the resolved outline for the active document. Nest groups only when the outline view defines them. Render links from the outline's published anchor values. For scroll tracking in a custom document wrapper, give `Document.Root` its `trackOutline` option. In a nested reading pane, add `data-docs-scroll-root` to the element that actually scrolls.

Test the same heading link three ways: from the outline, from a new tab and from a link copied before hydration. A heading hidden in the outline can still have a valid anchor in the article.

## Add search and reading controls

Give Search a backend that returns the same authorized publication as the page. Use the [search parts](/framework/hosts/#share-a-theme-across-hosts) for the input and result list. Scope an asynchronous result to the query and selected edition that produced it. Keep a status available for loading, empty results and errors. A route change should leave the visitor in the new article rather than return focus to an input that was removed.

Place [reading preferences and feedback](/framework/reading/) close to their article. The host owns feedback delivery. Keep access checks on the submission endpoint and send the article identity and resolved edition so the feedback can be interpreted after the next publication.

## Apply a native theme

Use the shared tokens for typography, surfaces and state colors, and the framework's `defineTheme` for named regions and custom renderers. A Next server layout can apply generated token CSS before client controls hydrate. Put the smallest interactive part that needs browser state in a client component. Test its first render at a direct fragment URL in the two color schemes.
