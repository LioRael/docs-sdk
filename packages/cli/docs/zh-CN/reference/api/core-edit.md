# @docs-sdk-dev/core/edit

## 导出 [#exports]

从 `@docs-sdk-dev/core/edit` 导入。完整签名见已安装入口的 TypeScript 声明。

### AtomicContentStore

支持多文档原子写入的适配器提供此项能力。

### AuthoredContent

### ContentDiff

### ContentPatch

### ContentRelease

### ContentRevision

### ContentStore

### DraftWatchOptions

### DraftWrite

### MarkdownBlockEdit

### MdxAttributeEdit

### PublicationStore

内存适配器和文件适配器共用的公开读取能力。

### WatchableContentStore

### createEditSession

编辑器拥有自己的工作副本。批次或持久提交失败时保留上一个工作副本。

### createMemoryContentStore

支持原子草稿写入和单一发布指针的内存修订历史。需要显式选择公开读取集合。

### createPublishedView

固定一个发布版本，只公开宿主授权给当前读者的文档 ID。

### diffContent

比较手写内容，候选补丁之外保留共同的前缀和后缀。

### editMdxAttribute

替换一个字面量 MDX 属性，保留其他所有源字节。

### editableMdxElements

定位受支持语义 MDX 中的元素与字面量属性，保留原始源码偏移。

### inspectMarkdownBlocks

子节点索引从文档根开始。列表与其块之间，列表项占一层。

### isAuthoredContent

### locateMarkdownBlock

按 `inspectMarkdownBlocks` 返回的路径定位手写 Markdown 块。

### markdownValueSpans

使用与投影相同的节点，返回文本中可包含值绑定的源码片段。

### patchContent

作用于当前工作值的纯补丁。移动目标使用移除元素后的序列索引。

### reviewMarkdownBlock

对照一个固定来源检查按位置替换的改动，并返回确切的原片段与候选内容。

### supportsAtomicDrafts

收窄已有草稿 store 的范围，无需写入。

### supportsDraftWatch

草稿观察为可选能力，与发布独立。

### supportsPublication

发布包含固定版本读取及回滚。四个方法属于同一个适配器。

### watchDraft

基于适配器经验证且感知修订版的读取，派生草稿观察。
