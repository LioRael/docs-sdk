# Resource Preview

## Interactive preview

This resource reads the current publication manifest to report its schema version and document count.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/web/resource-preview` |
| React 19 | `@docs-sdk-dev/web/resource-preview` |

```mdx
<Example ref="framework-resource-preview" />
```

This preview comes from the site's build-profile resource provider. The profile captures and compiles the entry as an ESM asset. Its `mount({ host, signal })` reads the actual publication manifest and returns a disposer. The source disclosure shows the captured module that builds the preview.

For Next.js, use `esbuildBuildProfile()` in the producer and serve the compiled publication assets from the App Router resource route.

## Anatomy

Publish resource profile output with a readable fallback. The renderer produces the loading control from the resource plan. `resourcePreviewUrl`, `resourcePreviewPlan`, `resourcePreviewCandidates` and `resourceIsland` are Web Foundation helpers for custom hosts.

## State, styling and accessibility

A preview can be opened from a keyboard-operable control and prepared on intent. Keep the fallback and useful loading or failure text. Treat preview assets as trusted publication output and leave authorization at the route or resource boundary.

## Rendering and projection

Publish the Markdown view independently of the Web assets. Use an iframe sandbox protocol for an external preview that runs across origins.

## API reference

[Resource preview helpers](../../behaviors/resources.md#resourcepreviewplan). [Host integration](../../hosts.md).
