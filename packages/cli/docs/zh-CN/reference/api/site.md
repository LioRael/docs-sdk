# @docs-sdk-dev/site

## 导出 [#exports]

从 `@docs-sdk-dev/site` 导入。完整签名见已安装入口的 TypeScript 声明。

### ComponentDefinition

可在 MDX 页面使用的组件。可移植投影供 Markdown、搜索、Agent 和 Site 首屏使用。`web` 可指定 Solid 模块，Site 会在该位置挂载其默认导出。

### ComponentProp

### ComposedView

### DeliveryAdapter

受信任适配器在配置的构建宿主中执行。发布器将返回文件写到 `delivery/<id>/`。

### DocsConfig

### DocsConfigFactory

### FolderDefaults

### FolderMetadata

### FrontmatterSchema

### PageView

用受信任的原生模块渲染已有手写文档。

### PublicationConfig

### SiteTheme

### SourceView

在生产端编排捕获的记录或具名来源集合。

### StandardSchemaV1

Zod、Valibot、ArkType 等实现的 Standard Schema 接口（standardschema.dev）。Docs SDK 只依赖该接口，项目可继续使用已有验证库。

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

声明 SEO 默认值，可选传入发布上下文和文档选择器。

### defineOgRenderer

### defineOgTemplate

### definePublication

### defineTheme

### defineTokens

### gitChangelog

由同一组固定提交生成的集合及可选 RSS 输出。

### nav

### publish

### serveSite
