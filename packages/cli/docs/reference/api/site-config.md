# Site configuration

## Exports

Import from `@docs-sdk-dev/site/config`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ComponentDefinition

A component MDX pages can use. Its portable projection supplies published Markdown, search, agents and the Site's
first paint. `web` optionally names a Solid module whose default export the Site mounts in its place.

### ComponentProp

### DocsConfig

```typescript
export interface DocsConfig {
    access?: AccessDefinition;
    assetAccess?: Readonly<Record<string, AccessRule>>;
    views?: readonly ProjectViewDefinition[];
    connections?: readonly Connection[];
    templates?: readonly import("@docs-sdk-dev/core").TemplateDefinition<any>[];
    resourceDiscovery?: import("@docs-sdk-dev/core/resources").ProjectResourceDiscovery;
    /** For programmatic projects. File-based projects can place these alongside content. */
    metadata?: readonly import("@docs-sdk-dev/core").MetadataDefinition[];
    ogTemplates?: readonly import("@docs-sdk-dev/core").OgTemplateDefinition[];
    ogRenderers?: readonly import("@docs-sdk-dev/core").OgRendererDefinition[];
    context?: import("@docs-sdk-dev/core/context").ProjectContext;
    /** Trusted values and providers for static publication projections. */
    values?: import("@docs-sdk-dev/core").ValueEnvironment;
    publication?: import("./publication-targets.js").PublicationConfig;
    /** Upgradeable capability bundles. Individual contributions can be selected with selectExtension. */
    presets?: readonly import("@docs-sdk-dev/core/extensions").Extension[];
    extensions?: readonly import("@docs-sdk-dev/core/extensions").Extension[];
    outlines?: readonly (import("@docs-sdk-dev/reader").OutlineDefinition & {
        id: string;
    })[];
    examples?: readonly ReturnType<typeof import("@docs-sdk-dev/core").defineExample>[];
    preferences?: import("@docs-sdk-dev/reader").ReadingPreferences;
    /** Installed documentation packages that MDX may embed, pinned by the consuming project. */
    packageIncludes?: Readonly<Record<string, {
        version: string;
        inventoryRevision: string;
        siteUrl?: string;
        facts?: readonly string[];
    }>>;
    modules?: readonly (ReturnType<typeof import("@docs-sdk-dev/core/authoring").workspace> | (import("@docs-sdk-dev/core/authoring").ModuleMount & {
        package: string;
        version: string;
        inventoryRevision: string;
    }))[];
    /** Substitute a discovered template wherever the exact source and template ID are used. */
    templateReplacements?: readonly {
        source: string;
        id: string;
        use: string;
    }[];
    module?: ModuleDefinition;
    sources?: readonly (SourceInstance<any> | ContentProvider)[];
    collections?: Collections | ((read: ReadSource, entities: readonly EntityInput[]) => Collections);
    entities?: readonly EntityInput[];
    relations?: readonly RelationContribution[];
    providers?: readonly ContentProvider[];
    /**
     * Pages declared by hand. Markdown, MDX, structured JSON, and trusted TS/TSX authoring modules are discovered under `content/`.
     */
    pages?: readonly PageInput[];
    /** Match local project-relative paths; map changes their logical placement under the content root. */
    pageDiscovery?: {
        include?: readonly string[];
        exclude?: readonly string[];
        map?(input: {
            file: string;
            path: string;
        }): string | undefined;
    };
    /**
     * Components MDX pages may use, made with defineComponent: literal props, a required Markdown projection that
     * Markdown, search and agents read, and an optional Solid module the site mounts in its place.
     */
    components?: readonly ComponentDefinition<any>[];
    /**
     * A Standard Schema (Zod, Valibot, ArkType…) every page's frontmatter must match, or a function choosing one per page
     * by scope, ID or edition. Fields Docs SDK does not read become the page's `meta`, with the schema's defaults.
     */
    frontmatter?: FrontmatterSchema;
    /** Standard schemas selected explicitly by directory or page metadata. */
    metadataSchemas?: Readonly<Record<string, FrontmatterSchema>>;
    /** Severity overrides and reasoned exceptions for documentation contracts. */
    contracts?: ContractConfig;
    /** Additional deterministic checks over the compiled graph. */
    contractRules?: readonly Contract[];
    /**
     * The deployed site. `title` names it in page titles, the header and llms.txt (default "Documentation"); with a
     * `url`, builds write sitemap.xml and canonical links with absolute page URLs.
     */
    site?: {
        context?: import("@docs-sdk-dev/core/context").PublishedContext;
        /** Stable project identity used for reading preferences across base path changes. */
        persistenceId?: string;
        /** Import origin-wide legacy Context keys on a dedicated project origin. */
        migrateLegacyContext?: boolean;
        theme?: ThemeConfig;
        url?: string;
        title?: string;
        searchCode?: "include" | "exclude";
        labels?: Record<string, Record<string, string>>;
        access?: AccessRule;
        auth?: {
            login?: string;
            denied?: string;
            upgrade?: string;
            logout?: string;
            routes?: readonly string[];
        };
        /** Where people edit a page's source, with {path} for its project path, such as https://github.com/o/r/edit/main/{path}. */
        editUrl?: string;
        /** Optional HTTPS GitHub repository URL for the default theme header. */
        githubUrl?: string;
        /** The image link previews show: a site path to a file in public/ (absolute with `url`) or an absolute http(s) URL. */
        image?: string;
        /**
         * `sidebar: "section"` lists only the current section in the sidebar, with other sections and folders off the
         * current path as one link each. `"window"` also limits siblings in large folders; `"all"` (the default) lists every section. `"auto"` switches from all to window above 100 navigation items. `titles` names
         * sections and folders by scope, such as `{ reference: "API" }`, in the navigation and llms.txt.
         */
        outline?: import("@docs-sdk-dev/reader").OutlineSetting;
        navigation?: {
            views?: Record<string, import("@docs-sdk-dev/core").NavigationViewDefinition>;
            sidebar?: "all" | "section" | "window" | "auto";
            titles?: Record<string, LocalizedText>;
        };
    };
    /** URLs that moved. Builds publish a static redirect page at each `from`; impact reports old URLs left without one. */
    redirects?: readonly Redirect[];
    /** Exact logical scope names (identity.scope), independent of navigation placement. */
    scopes?: Readonly<Record<string, {
        dimensions: import("@docs-sdk-dev/reader").DimensionDefinitions;
    }>>;
    /**
     * Shared definitions, or the order edition URLs name dimensions in. Unlisted edition axes follow alphabetically.
     */
    dimensions?: readonly string[] | import("@docs-sdk-dev/core").AuthorDimensionDefinitions;
    /** Default editions (with shorter URLs), offered locales, fallback to the default locale, and version entry pages. */
    editions?: EditionPolicy;
    /**
     * How edition URLs read. The default, `{ editions: "pairs" }`, names each dimension after the scope:
     * `/cli/version/v2/locale/fr/install/`. `{ editions: "values" }` leads with the values in `dimensions` order:
     * `/v2/fr/cli/install/`, or `/fr/v2/cli/install/` with `dimensions: ["locale", "version"]`. `omitDefaults: true`
     * leaves `editions.defaultVersion`/`defaultLocale` out of canonical URLs, and `redirectPairs: true` redirects the
     * pairs-style URLs after switching. Switching changes every edition URL; `docs impact` lists the old ones.
     */
    urls?: UrlPolicy;
}
```

### DocsConfigFactory

### FolderDefaults

### FolderMetadata

### FrontmatterSchema

### PageView

Render an existing authored document with a trusted native module.

### StandardSchemaV1

The Standard Schema interface (standardschema.dev) that Zod, Valibot, ArkType and others implement. Docs SDK depends
on the interface only, so a project brings the validation library it already uses.

### ThemeConfig

### ThemePreset

### ThemeTokens

### ViewModule

### defineComponent

```typescript
export declare function defineComponent<S extends DataSchema>(definition: ComponentDefinition<{}, OutputOf<S>> & {
    schema: S;
    props?: never;
}): ComponentDefinition<{}, OutputOf<S>>;
export declare function defineComponent<const D extends Record<string, ComponentProp> = {}>(definition: ComponentDefinition<D>): ComponentDefinition<D>;
```

### defineConfig

```typescript
export declare function defineConfig(config: DocsConfig): DocsConfig;
export declare function defineConfig(config: DocsConfigFactory): DocsConfigFactory;
```

### defineMeta

```typescript
export declare const defineMeta: (metadata: FolderMetadata) => FolderMetadata;
```

### defineRenderers

### defineTheme

```typescript
export declare function defineTheme(theme: ThemeDefinition): SolidDocsTheme;
/** @deprecated Use defineTokens for a visual token preset. */
export declare function defineTheme(preset: ThemePreset): ThemePreset;
```

### defineThemeProfile

### defineTokens

```typescript
export declare function defineTokens(preset: ThemePreset): ThemePreset;
```

### nav
