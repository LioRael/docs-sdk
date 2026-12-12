---
description: "选择公开模块，查看根据已安装软件包生成的声明。"
---

# 公开 API

本参考描述用于构建这一版手册的包。不同发布版本之间的差异见[运行时和软件包兼容性](/zh-CN/reference/compatibility/)。按任务选择相应的包。下列各页从公开的 TypeScript 入口生成，包括重载、声明的参数和可用的 JSDoc。[公开模块索引](/zh-CN/reference/api/module-index/)列出源码发行版的全部带类型导入路径。使用 npm 安装时，应核对所装包自身的 `exports` 和 `types`。

### 只读一个小节 [#one-section]

从[读取固定版本发布物](/zh-CN/sdk/reader/)的第一个示例开始。在 `openDocs` 返回的对象上调用 `docs.withContext({ locale: "zh-CN" }).read("get-started/installation", { section: "body" })`。当 `status` 为 `exact` 时读取 `value.markdown`。如果要核对重载或参数类型，直接跳到 [openDocs 声明](/zh-CN/reference/api/reader/#opendocs)。

使用 npm 0.8.1 时，先查看[API 差异](/zh-CN/reference/compatibility/#release-behavior)，再使用源码中的编译器、缓存和 SSR 选项。

### 阅读成员契约 [#read-a-member-contract]

公开签名下的条目列出解析后的 SDK 成员。`Root().props.value` 表示传给 `Root` 的 props 中的 `value` 字段。括号中出现数字时，按声明顺序标识重载。成员旁的类型给出允许传入的值或返回类型。可选表示调用者可省略该参数或属性。默认值来自明确声明的 JSDoc。有关运行时行为，请参阅对应组件指南或配置默认值。

| 任务                               | 入口                                                |
| ---------------------------------- | --------------------------------------------------- |
| 配置网站、元数据和主题             | [Site 配置](/zh-CN/reference/api/site-config/)      |
| 声明来源、集合、模板或文档模块     | [来源和编写](/zh-CN/reference/api/core-authoring/)  |
| 在控件间共享读者选择               | [上下文与绑定](/zh-CN/reference/api/core-context/)  |
| 提供可复用功能                     | [扩展](/zh-CN/reference/api/core-extensions/)       |
| 在浏览器、CLI 或 Worker 中读发布物 | [可移植 Reader](/zh-CN/reference/api/reader/)       |
| 查找已安装 npm 包的文档            | [已安装的文档](/zh-CN/reference/api/reader-node/)   |
| 跨软件包解析文档                   | [依赖解析](/zh-CN/reference/api/linker/)            |
| 在 Solid 应用里呈现文档            | [Solid 运行时](/zh-CN/reference/api/solid/)         |
| 生成声明或组件页面                 | [TypeScript 参考](/zh-CN/reference/api/typescript/) |
| 生成操作与 schema 文档             | [OpenAPI 参考](/zh-CN/reference/api/openapi/)       |

需要一份可运行的配置时，参阅[生成参考文档](/zh-CN/framework/generation/)。宿主需要读取已发布字节时，参阅[读取固定修订版](/zh-CN/sdk/reader/)。

如需通过 HTTP 读取本站已发布的文档，请参阅 [Docs SDK 文档 API](/zh-CN/developers/)。
