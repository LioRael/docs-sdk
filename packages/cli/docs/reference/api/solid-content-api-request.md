# @docs-sdk-dev/solid/content/api-request

## Exports

Import from `@docs-sdk-dev/solid/content/api-request`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BuiltRequest

### PanelCredential

### PanelParameter

The request a "Try it" panel sends, from its props and what the reader typed. Kept free of the DOM so it can be
tested on its own. The props come from `@docs-sdk-dev/openapi` (`requestPanel`); this file reads them by shape.

### PanelProps

### PanelText

### RequestResult

### RequestSnapshot

### buildRequest

The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
`field: "body"` so the panel can point at it.

### createApiRequestBehavior

### credentialKey

### formatBody

A response body for reading: JSON indented when the response says it is JSON and parses, otherwise as received.

### initialValues

The starting value of every field: parameter examples and the body example. Credentials always start empty.

### parameterKey

Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`.

### parseRequestPanel

### requestPanelFields
