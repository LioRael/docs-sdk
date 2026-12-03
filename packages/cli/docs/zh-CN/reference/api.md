# 公开 API

本参考描述用于构建这一版手册的包。不同发布版本之间的差异见[运行时和软件包兼容性](compatibility.md)。按任务选择相应的包。下列各页从公开的 TypeScript 入口生成，包括重载、声明的参数和可用的 JSDoc。[公开模块索引](api/module-index.md)列出源码发行版的全部带类型导入路径。使用 npm 安装时，应核对所装包自身的 `exports` 和 `types`。

| 任务                               | 入口                                                |
| ---------------------------------- | --------------------------------------------------- |
| 配置网站、元数据和主题             | [Site 配置](api/site-config.md)      |
| 声明来源、集合、模板或文档模块     | [来源和编写](api/core-authoring.md)  |
| 在控件间共享读者选择               | [上下文与绑定](api/core-context.md)  |
| 提供可复用功能                     | [扩展](api/core-extensions.md)       |
| 在浏览器、CLI 或 Worker 中读发布物 | [可移植 Reader](api/reader.md)       |
| 查找已安装 npm 包的文档            | [已安装的文档](api/reader-node.md)   |
| 跨软件包解析文档                   | [依赖解析](api/linker.md)            |
| 在 Solid 应用里呈现文档            | [Solid 运行时](api/solid.md)         |
| 生成声明或组件页面                 | [TypeScript 参考](api/typescript.md) |
| 生成操作与 schema 文档             | [OpenAPI 参考](api/openapi.md)       |

需要一份可运行的配置时，参阅[生成参考文档](../framework/generation.md)。宿主需要读取已发布字节时，参阅[读取固定修订版](../sdk/reader.md)。
