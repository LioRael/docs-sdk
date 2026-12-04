# Site configuration

## Exports

Import from `@docs-sdk-dev/site/config`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ComponentDefinition

A component MDX pages can use. Its portable projection supplies published Markdown, search, agents and the Site's
first paint. `web` optionally names a Solid module whose default export the Site mounts in its place.

### ComponentProp

### DocsConfig

```typescript
export type DocsConfig = ProjectConfig & {
    site?: {
        vite?: SiteViteConfig;
    };
};
```

### DocsConfigFactory

### FolderDefaults

### FolderMetadata

### FrontmatterSchema

### PageView

Render an existing authored document with a trusted native module.

### SiteViteConfig

### SiteViteOptions

Site owns entry points, output, publication, and the build environment.

### SiteVitePhase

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

### defineTokens

```typescript
export declare function defineTokens(preset: ThemePreset): ThemePreset;
```

### nav
