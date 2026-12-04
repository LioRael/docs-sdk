# Site 配置

## 导出 [#exports]

从 `@docs-sdk-dev/site/config` 导入。完整签名见已安装入口的 TypeScript 声明。

### ComponentDefinition

可在 MDX 页面使用的组件。可移植投影供 Markdown、搜索、Agent 和 Site 首屏使用。`web` 可指定 Solid 模块，Site 会在该位置挂载其默认导出。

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

用受信任的原生模块渲染已有手写文档。

### SiteViteConfig

### SiteViteOptions

Site owns entry points, output, publication, and the build environment.

### SiteVitePhase

### StandardSchemaV1

Zod、Valibot、ArkType 等实现的 Standard Schema 接口（standardschema.dev）。Docs SDK 只依赖该接口，项目可继续使用已有验证库。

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
