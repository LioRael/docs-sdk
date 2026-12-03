import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({
  scope: "reference/api",
  symbolScope: "reference",
  modules: {
    "@docs-sdk-dev/site/config": {
      id: "site-config",
      title: "Site configuration",
      exports: [
        "defineConfig",
        "DocsConfig",
        "defineMeta",
        "defineComponent",
        "defineTheme",
        "defineTokens",
      ],
    },
    "@docs-sdk-dev/core/authoring": {
      id: "core-authoring",
      title: "Sources and authoring",
      exports: [
        "files",
        "defineSource",
        "SourceCollection",
        "defineCollection",
        "defineView",
        "defineTemplate",
        "extendTemplate",
        "defineModule",
        "defineMetadata",
        "defineOgTemplate",
        "defineOgRenderer",
      ],
    },
    "@docs-sdk-dev/core/metadata": {
      id: "metadata",
      title: "Metadata resolution",
      exports: ["MetadataInput", "ResolvedMetadata", "resolveMetadata"],
    },
    "@docs-sdk-dev/core/context": {
      id: "core-context",
      title: "Context and bindings",
      exports: ["defineContext", "defineContextKey", "defineDerivedContext", "contextBinding"],
    },
    "@docs-sdk-dev/core/extensions": {
      id: "core-extensions",
      title: "Extensions",
      exports: [
        "defineExtension",
        "Extension",
        "defineContentType",
        "defineEntityType",
        "defineRelationType",
        "createRegistry",
      ],
    },
    "@docs-sdk-dev/reader": {
      id: "reader",
      title: "Portable Reader",
      exports: [
        "openDocs",
        "createReader",
        "doc",
        "packageDoc",
        "semanticOutline",
        "defineOutline",
        "OutlineView",
        "OutlineProjection",
        "outlineViews",
        "outlineTree",
      ],
    },
    "@docs-sdk-dev/reader/node": {
      id: "reader-node",
      title: "Installed documentation",
      exports: ["openPackageDocs", "findInstalledPackage", "createDocumentationResolver"],
    },
    "@docs-sdk-dev/linker": {
      id: "linker",
      title: "Dependency resolution",
      exports: ["resolveIntegration", "compareIntegrationLocks", "resolveModuleImports"],
    },
    "@docs-sdk-dev/solid": {
      id: "solid",
      title: "Solid runtime",
      exports: ["createDocsRuntime", "DocsRuntime", "createDocumentPresenter", "DocsProvider"],
    },
    "@docs-sdk-dev/solid/document": {
      id: "solid-document",
      title: "Solid document parts",
      exports: ["Document", "useCurrentDocument"],
    },
    "@docs-sdk-dev/react/document": {
      id: "react-document",
      title: "React server document parts",
      exports: ["Document", "DocumentDetails"],
    },
    "@docs-sdk-dev/react/document/client": {
      id: "react-document-client",
      title: "React bound document parts",
      exports: ["Document", "useCurrentDocument"],
    },
    "@docs-sdk-dev/react/content": {
      id: "react-content",
      title: "React content rendering",
      exports: ["Content", "DocumentContent", "Heading", "Table", "Callout"],
    },
    "@docs-sdk-dev/react/content/client": {
      id: "react-content-client",
      title: "React interactive content",
      exports: ["ContentTabs", "MediaZoom", "PackageInstall", "ApiReference", "Playground"],
    },
    "@docs-sdk-dev/react/outline": {
      id: "react-outline",
      title: "React outline",
      exports: [
        "Outline",
        "ScrollSpy",
        "useOutline",
        "createOutlineBehavior",
        "createScrollSpyBehavior",
        "createAnchorNavigationBehavior",
      ],
    },
    "@docs-sdk-dev/react/reading": {
      id: "react-reading",
      title: "React reading",
      exports: ["Reading", "useReadingProgress", "createReadingProgressBehavior"],
    },
    "@docs-sdk-dev/react/feedback": {
      id: "react-feedback",
      title: "React feedback",
      exports: ["Feedback", "createFeedbackBehavior"],
    },
    "@docs-sdk-dev/react/navigation": {
      id: "react-navigation",
      title: "React navigation",
      exports: ["Navigation", "Breadcrumb", "Pagination"],
    },
    "@docs-sdk-dev/react/search": {
      id: "react-search",
      title: "React search",
      exports: ["Search", "SearchDialog", "useSearchBehavior"],
    },
    "@docs-sdk-dev/react/dimension-picker": {
      id: "react-dimension-picker",
      title: "React dimensions",
      exports: ["Dimension", "DimensionPicker", "useDimensionBehavior"],
    },
    "@docs-sdk-dev/react/theme": {
      id: "react-theme",
      title: "React themes",
      exports: ["defineTheme", "defineTokens", "DocsLayout", "themeTokenStyles"],
    },
    "@docs-sdk-dev/next/server": {
      id: "next-server",
      title: "Next.js App Router",
      exports: ["createDocs", "publicPublication", "openAccessPublication"],
    },
    "@docs-sdk-dev/solid/outline": {
      id: "solid-outline",
      title: "Solid outline",
      exports: [
        "Outline",
        "ScrollSpy",
        "createOutlineBinding",
        "createOutlineBehavior",
        "createScrollSpyBehavior",
        "createAnchorNavigationBehavior",
      ],
    },
    "@docs-sdk-dev/typescript": {
      id: "typescript",
      title: "TypeScript references",
      exports: ["components", "componentLibrary", "sdkReference", "extractSdkExports"],
    },
    "@docs-sdk-dev/openapi": {
      id: "openapi",
      title: "OpenAPI references",
      exports: ["apiReference", "extractOpenApi", "openApiEntities"],
    },
  },
})
