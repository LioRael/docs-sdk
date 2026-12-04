---
description: "通过编译诊断定位无效输入、过期方案和投影中缺失的内容。"
---

# 诊断构建失败

先查看失败的命令和它给出的第一个带位置的错误。 `docs diagnostics --json` 为编辑器或 Agent 提供结构化发现项。报告问题时，保留诊断代码、源路径、行号和文档标识。

| 代码                             | 检查内容                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `DOCS_LINK_BROKEN`               | 确认目标能解析为页面、重定向或公开文件。链接带片段时，核对构建后目标版本的标题。             |
| `DOCS_SITE_INVALID`              | 查看所报配置字段，以及 [Site 配置](/zh-CN/reference/api/site-config/)声明的预期类型。        |
| `DOCS_ACCESS_INVALID`            | 检查所报声明。确认已配置访问定义、所有策略名都存在，且资源 URL 可解析到输入。                |
| `DOCS_ACCESS_DELIVERY`           | 当前输出方式无法安全交付受限内容。使用相应的[服务端发布物](/zh-CN/site/access/#构建和部署)。 |
| `DOCS_ACCESS_UNSUPPORTED`        | 将规则移到受支持的上级内容块、章节、模板或资源。编译器会报告不安全的投影。                   |
| `DOCS_CONTRACT_FAILED`           | 检查指定实体和规则，更新来源或适用的契约策略。                                               |
| `DOCS_DERIVATION_SOURCE_MISSING` | 核对请求的来源上下文。恢复来源版本、选择其他现有来源，或将目标声明为独立版本。               |
| `DOCS_DERIVATION_AMBIGUOUS`      | 明确来源上下文并处理重复的版本标识。                                                         |
| `DOCS_DERIVATION_CYCLE`          | 核对报告中的依赖路径，移除或调整其中一条关系。                                               |
| `DOCS_PLAN_STALE`                | 已复核的输入或候选方案发生变化。重新预览、比对差异并应用新修订版。                           |
| `DOCS_CONTENT_JSON`              | 检查所报内容块、属性和行号。原生文档要求有效 JSON，且块 ID 唯一。                            |
| `DOCS_TYPESCRIPT_REFERENCE`      | 确认请求的公开导出存在于解析到的 TypeScript 入口，核对消费端模块解析设置。                   |
| `DOCS_GRAPHQL_SCHEMA`            | 验证捕获的 GraphQL SDL，补齐命名类型定义。                                                   |
| `DOCS_ASYNCAPI_SCHEMA`           | 检查 AsyncAPI 3 文件，确保操作引用的频道能在同一文件中解析。                                 |
| `DOCS_SOURCE_CONFLICT`           | 检查记录身份、版本维度、关联基数和写入的关联字段。                                           |
| `DOCS_EDIT_INVALID`              | 对照工作副本检查补丁范围、预期源文本和支持的块操作。                                         |
| `DOCS_STORE_INTEGRITY`           | 核对存储是否返回了固定发布版中指定的文档和修订版。                                           |
| `DOCS_SKILL_REFERENCE`           | 在 Skill 发布目标中核对完整文档身份及可选的小节 ID。                                         |

如果验证成功但部署失败，请对构建修订版运行 `docs verify`。确认实际上传的是当前发布物文件，且宿主使用了配置指定的 URL 前缀。若已安装依赖缺少文档，从实际使用该依赖的项目运行查询，对比确切的软件版本和文档版本。
