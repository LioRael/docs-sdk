---
dimensions: { locale: en }
description: "Address documents, sections and facts across routes, contexts and publication revisions."
---

# Document identity and resolution

A document ID names the thing a reader wants to read. A route tells a browser where to find one edition. For example, English and French install guides can both use the ID `cli/install` while each has its own route and title.

A semantic ID includes the entity type and subject path. The section `section:cli/install#requirements` can retain its identity when the heading “Requirements” becomes “Before you begin”. Use IDs in references that must survive a URL or display-name change.

## Select an edition

A context supplies dimensions such as locale and version. Reader compares the available editions with the request. Handle unavailable and ambiguous results explicitly. If an application wants to fall back to a default language, make that choice visible and keep the original request available to the caller.

A revision pins the bytes being read. Use the inventory revision when composing pages from one publication or retaining the source of an answer. Two builds can contain the same document IDs and different facts.

A page can pin the exact fact edition it describes in frontmatter. Copy the selected variant ID and the revision in the domain you reviewed. Use `fact` for content and schema changes, `provenance` for evidence changes, or `variant` to track both. `reference-current` checks both the selected variant ID and the stated revision domain.

```yaml
references:
  - object: api:reference/getComponent
    pin:
      variant: api:reference/getComponent@version=v2
      domain: fact
      version: 1
      revision: "<factRevision from the selected variant>"
```

## Start with a document

Ordinary prose remains a document. Extract a fact when someone must query its value, trace it to a source line, or check a promise about it. For example, a generated parameter table can derive from field entities. It then becomes possible to find the pages affected when a parameter becomes required. See [validation and impact](/sdk/contracts/).
