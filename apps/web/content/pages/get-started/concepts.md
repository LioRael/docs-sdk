---
dimensions: { locale: en }
description: "Follow one page from its source to a published section."
---

# Core concepts

A Markdown file in `content/guide/install.md` becomes a document with scope `guide` and ID `install`. Its default address is `/guide/install/`. Change its heading to edit the displayed title while keeping its identity.

A heading divides a page into material a reader can link to. The build publishes HTML for the browser, Markdown for tools and a manifest that tells a host where to find the artifacts. Read a particular edition when the answer depends on a language or software version.

Start with a second Markdown file when you need a second page. A collection becomes useful when a source supplies many related records. Add a template when those records should produce sections in a shared structure. [Generate documentation from records](/framework/generation/) explains the transition.
