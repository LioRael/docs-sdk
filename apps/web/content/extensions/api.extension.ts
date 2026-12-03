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
