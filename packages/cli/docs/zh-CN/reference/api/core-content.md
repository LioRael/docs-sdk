# @docs-sdk-dev/core/content

## 导出 [#exports]

从 `@docs-sdk-dev/core/content` 导入。完整签名见已安装入口的 TypeScript 声明。

### AnnotationProjection

### AttributeSchema

### BlockOrigin

内容所属方，包括提供插槽覆盖的调用方。

### BlockProjection

### ContentBlock

### ContentExtensionSchemas

### ContentOutlineContribution

### ContentProjections

### ContentReference

### ContentTree

### ContentType

### CustomBlock

### CustomBlockSchema

### DocumentProp

### DocumentView

### FragmentInclude

### Inline

### InlineAnnotation

### InstanceBlock

### JsonValue

### ListBlock

### LiteralBlock

### MediaBlock

### ParagraphBlock

### TableAlignment

### ViewDependency

### affectedViews

重新解析记录在案的读取，以发现被移除、已变更、有歧义或新出现的更具体变体。

### composeContent

用与内嵌片段相同的引用和投影规则，解析直接编写的结构树。

### composeView

生成有独立编排位置的文档。内嵌内容和自定义块读取同一个由上下文固定的索引。

### content

### createContent

### defineContentType

### defineProjectionTarget

### detachFragment

将已解析实例复制到本地维护的字面量块中，并保留原始读取回执。

### documentPropsJsonSchema

### isContentTree

在将 JSON 解码数据用作文档或片段内容前进行验证。

### isMediaBlock

### parseContentMarkdown

Markdown 是权威源。偏移采用这一确切源码字符串的 UTF-16 位置。

### parseContentMdx

将语义 MDX 读为可移植内容。含可选 YAML frontmatter 的手写文件可设置 `page`。

### projectContent

将解析后的内容块一同投影，使标题锚点和 Markdown 链接定义共享文档作用域。

### projectTargets

输出所请求的表示形态，自定义目标与内置目标可共用已计算投影。

### upgradeContentBlocks

在所属内容树的副本上升级已注册的块及行内标注。

### upgradeCustomBlock

升级副本。编写宿主可以显式提交结果，提交前检查块替换所依据的修订版。
