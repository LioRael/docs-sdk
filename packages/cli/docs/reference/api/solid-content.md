# @docs-sdk-dev/solid/content

## Exports

Import from `@docs-sdk-dev/solid/content`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Accordion

### ApiReference

### Callout

### Cards

### CodeBlock

### CodeGroup

### CodeSource

### Content

### ContentTabs

### FileList

### Heading

### Media

### NativeContent

### NativeContentProps

### NativePageProps

### PackageInstall

### Playground

### Reference

### ReferenceTarget

### ResolvedReference

### Steps

### Table

### TypeTable

### buildRequest

The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
`field: "body"` so the panel can point at it.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### createAccordionBehavior

Opens and closes items from outside the accordion: an "Expand all" button,
a link to a question on the page or a test. Pass it as the `controller` option.

### createApiRequestBehavior

### createChoiceBehavior

### createCodeBlockBehavior

### createContentTabsBehavior

Selects and inspects tabs from outside them: a keyboard shortcut, a link
elsewhere on the page, the URL or a test. Pass it as the `controller` option.

### createHeadingBehavior

### createPlaygroundBehavior

### createReferenceBehavior

Resolve against the host's current Reader; opening a link never requires fetching its article body.

### credentialKey

### initialValues

The starting value of every field: parameter examples and the body example. Credentials always start empty.

### parameterKey

Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`.

### useNativePage
