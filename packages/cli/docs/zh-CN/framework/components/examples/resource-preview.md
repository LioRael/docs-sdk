# Resource Preview

## 交互预览

This resource reads the current publication manifest to report its schema version and document count.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/web/resource-preview` |
| React 19 | `@docs-sdk-dev/web/resource-preview` |

```mdx
<Example ref="framework-resource-preview" />
```

此预览由本站的构建配置资源提供方生成。配置会捕获入口并将其编译成 ESM 资源。`mount({ host, signal })` 读取实际发布清单并返回清理函数。展开源码可查看用于构建预览的捕获模块。

Next.js 可以在生产端使用 `esbuildBuildProfile()`，再通过 App Router 资源路由提供编译后发布物中的资源。

## 部件结构

发布资源配置输出时，提供可读的后备内容。渲染器按资源计划生成加载控件。`resourcePreviewUrl`、`resourcePreviewPlan`、`resourcePreviewCandidates` 和 `resourceIsland` 是 Web Foundation 为自定义宿主提供的帮助函数。

## 状态、样式和可访问性

预览可以由支持键盘的控件打开，并在检测到交互意图时准备。保留后备内容及实用的加载或失败文案。把预览资源作为受信任的发布输出，授权留在路由或资源边界。

## 渲染与投影

Markdown 视图独立于网页资源发布。跨源运行的外部预览使用 iframe 沙盒协议。

## API 参考

[资源预览帮助函数](../../behaviors/resources.md#resourcepreviewplan)。[宿主接入](../../hosts.md)。
