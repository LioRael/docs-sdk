# @docs-sdk-dev/core/testing

## 导出 [#exports]

从 `@docs-sdk-dev/core/testing` 导入。完整签名见已安装入口的 TypeScript 声明。

### verifyAtomicContentStore

在显式提供 `commitBatch` 的全新适配器上，验证草稿 CAS 的全有或全无语义。

### verifyContentStore

使用全新、可丢弃的适配器执行验证。Promise 完成后由夹具所有者清理。

### verifyPublicationStore

和 `verifyContentStore` 独立运行，使用另一个空夹具。

### verifyStoreCapabilities

各支持的契约用全新夹具运行并返回通过项。夹具可丢弃。
