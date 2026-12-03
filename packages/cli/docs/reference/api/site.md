# @docs-sdk-dev/site

## Exports

Import from `@docs-sdk-dev/site`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ComponentDefinition

A component MDX pages can use. Its portable projection supplies published Markdown, search, agents and the Site's
first paint. `web` optionally names a Solid module whose default export the Site mounts in its place.

### ComponentProp

### ComposedView

### DeliveryAdapter

Trusted adapters run inside the configured build host. The publisher writes their returned files under `delivery/<id>/`.

### DocsConfig

### DocsConfigFactory

### FolderDefaults

### FolderMetadata

### FrontmatterSchema

### PageView

Render an existing authored document with a trusted native module.

### PublicationConfig

### SiteTheme

### SourceView

Producer-side placement of captured records or a named source collection.

### StandardSchemaV1

The Standard Schema interface (standardschema.dev) that Zod, Valibot, ArkType and others implement. Docs SDK depends
on the interface only, so a project brings the validation library it already uses.

### ThemeConfig

### ThemePreset

### ThemeRegionProps

### ThemeTokens

### ViewModule

### buildSite

### defineComponent

### defineConfig

### defineMeta

### defineMetadata

Declare SEO defaults with optional publication context and document selectors.

### defineOgRenderer

### defineOgTemplate

### definePublication

### defineTheme

### defineTokens

### gitChangelog

A generated collection and an optional RSS delivery backed by the same pinned commits.

### nav

### publish

### serveSite
