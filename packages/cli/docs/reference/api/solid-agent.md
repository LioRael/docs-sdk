# @docs-sdk-dev/solid/agent

## Exports

Import from `@docs-sdk-dev/solid/agent`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocumentTarget

### createDocsAgent

An independent host supplies its read context and the exact actions it authorizes.

### createDocumentNavigationActions

Resolve against the current authorized host view for every action, including after soft navigation.

### createPlaygroundActions

Expose declared playground props in mounted, open views. Hosts retain action-time authorization.

### readingAction

Access to the document's read UI. Host callbacks that send requests or edit sources need their own policy.
