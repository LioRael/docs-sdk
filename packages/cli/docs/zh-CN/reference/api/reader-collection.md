# @docs-sdk-dev/reader/collection

## 导出 [#exports]

从 `@docs-sdk-dev/reader/collection` 导入。完整签名见已安装入口的 TypeScript 声明。

### CollectionQuery

### CollectionQueryHost

### CollectionRecord

由来源管理的记录版本。修订版涵盖视图读取的元数据和内容。

### FieldSelection

可移植的记录谓词只使用记录自己的标量字段。生产端可以将同样的条件发送给适配器。

### QueryDefinition

按常规版本选择、分页和依赖规则，将具名记录来源绑定到已编排视图。

### QueryView

### defineView

### diffCollectionViews

比较同一查询的两次执行。重新执行也会发现上一次读取集以外的记录。

### groupCollectionItems

对选定页面分组，保留分组首次出现的顺序及组内条目顺序。

### matchesFields

### queryCollection

先解析版本再筛选。同分按记录 ID 排序，输入重排后分页仍稳定。

### resolveQueryView
