# @docs-sdk-dev/reader/collection

## Exports

Import from `@docs-sdk-dev/reader/collection`. Inspect the installed entry’s TypeScript declarations for full signatures.

### CollectionQuery

### CollectionQueryHost

### CollectionRecord

One source-owned edition of a record. Revisions cover metadata and content read by the view.

### FieldSelection

Portable record predicates use only own scalar fields. A producer can send the same terms to an adapter.

### QueryDefinition

Bind a named record source to a placed view using the ordinary edition, paging and dependency rules.

### QueryView

### defineView

### diffCollectionViews

Compare two executions of the same query. Re-execution also discovers records outside the previous read set.

### groupCollectionItems

Group an already selected page. Preserve first-seen group order and item order within each group.

### matchesFields

### queryCollection

Resolve editions before filtering. Sort by record ID on ties so paging survives input reordering.

### resolveQueryView
