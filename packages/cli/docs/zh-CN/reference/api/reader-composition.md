# @docs-sdk-dev/reader/composition

## 导出 [#exports]

从 `@docs-sdk-dev/reader/composition` 导入。完整签名见已安装入口的 TypeScript 声明。

### AnnotationProjection

### BlockOrigin

内容所属方，包括提供插槽覆盖的调用方。

### BlockProjection

### ContentBlock

### ContentProjections

### ContentRenderGroup

### ContentTree

### DocumentView

### FragmentInclude

### LiteralBlock

### OverlayReceipt

### SlotOverlay

宿主选中的覆盖层为固定上游视图的具名插槽提供语义内容实体。

### ViewDependency

### ViewPlacement

由使用方应用选择的位置。嵌入位置可以省略路由。

### affectedViews

重新解析记录在案的读取，以发现被移除、已变更、有歧义或新出现的更具体变体。

### blockLosses

### composeContent

用与内嵌片段相同的引用和投影规则，解析直接编写的结构树。

### composeOverlays

先解析团队覆盖层，再将得到的内嵌内容传给常规视图生成器。

### composePublishedOverlays

只组合宿主已打开的公开导出。在覆盖层锁定记录中保留确切的上游和团队发布版本。

### composeView

生成有独立编排位置的文档。内嵌内容和自定义块读取同一个由上下文固定的索引。

### detachFragment

将已解析实例复制到本地维护的字面量块中，并保留原始读取回执。

### readFactScalar

对 JSON 块和手写 MDX 使用同一个标量选择器。

### selectFactValue
