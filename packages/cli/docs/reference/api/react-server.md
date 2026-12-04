# @docs-sdk-dev/react/server

## Exports

Import from `@docs-sdk-dev/react/server`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AdjacentPages

### Breadcrumb

### BuiltRequest

### Callout

### Cards

### CompiledPublication

### Content

Render a semantic fragment in a React view. Native page children already carry the compiled document body.

### ContentProps

### ContentRenderContext

### ContentRendererProps

### ContentRenderers

### DimensionSwitcher

### DocsAccess

Render account controls and statuses selected by the host's authorization boundary.

### DocsAccessProps

### DocsLayout

### DocsLayoutProps

### DocsLink

### DocsMetadata

Render the shared metadata in a server-rendered React document.

### DocsPage

### DocsRegions

### Document

### DocumentContent

### EditionNavigation

### FileList

### Heading

### IslandPreviews

### IslandResourceHints

Hosts supply candidates from the public, resolved page in reading order.

### Media

### MobileTableOfContents

### NativePageModule

### NativePageProps

### Navigation

### NavigationTree

### NavigationTreeInput

### NavigationTreeProps

### Pagination

### PanelProps

### PlaygroundValue

### PreparedDocsPage

Render the active language labels supplied with an already presented page.

### PresentedPage

### ReactDocsTheme

### Reference

### ReferenceTarget

### RequestSnapshot

### ResolvedReference

### Steps

### Table

### TableOfContents

### ThemeRegionProps

### TypeTable

### appearanceScript

### buildRequest

The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
`field: "body"` so the panel can point at it.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### composeThemes

Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions.

### createApiRequestBehavior

### createCompiledPublication

Open a compiled publication already scoped by the host for this request.

### createDocsRuntime

### createDocumentPresenter

### createHeadingBehavior

### createNavigationBehavior

A host supplies the current document and, optionally, a placement retained by its router.

### createNavigationTreeModel

### createPageContextPresenter

```typescript
export declare function createPageContextPresenter(manifest: Manifest, base?: string): (identity: Identity, contract: PublishedContext | undefined, { request, preferences, restricted, }?: {
    request?: Request;
    preferences?: ContextRequestPreferences;
    restricted?: boolean;
}) => Promise<{
    context: PublishedContext;
    contextSnapshot: import("@docs-sdk-dev/web/context-bridge").ContextSnapshot | undefined;
    contextBindings: Readonly<Record<string, import("@docs-sdk-dev/core").ContextPersistenceBinding>>;
    contextUrlKeys: string[];
    personalized: boolean;
    persistence: {
        projectId: string;
        namespace: string | undefined;
        account: string | undefined;
        legacyBasePath: string;
        migrateLegacyContext: boolean;
    } | undefined;
} | undefined>;
```

### createPlaygroundBehavior

### createPublishedDocumentPresenter

### createReferenceBehavior

Resolve against the host's current Reader; opening a link never requires fetching its article body.

### credentialKey

### defaultRenderers

### defineRenderers

### defineTheme

### defineThemeProfile

### defineTokens

### initialValues

The starting value of every field: parameter examples and the body example. Credentials always start empty.

### navigationWindow

A window keeps the first and last siblings and the links into adjacent windows reachable without JavaScript.

### parameterKey

Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`.

### renderArtifact

### renderMetadataHead

### resolveNavigationState

### resolveTheme

### themeRenderers

### themeTokenStyles

CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance.

### uiSdkTheme

### visibleNavigationSiblings
