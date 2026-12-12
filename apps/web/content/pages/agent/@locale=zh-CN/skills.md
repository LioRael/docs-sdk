---
description: "安装用于产品文档的 product-docs，或选择 Site、Framework、SDK 技术 Skill。"
---

# 安装 Docs SDK Skill

构建、审查或维护产品手册时，优先安装 `product-docs`。它可以独立使用，Agent 会从项目源文件和与安装版本匹配的 Docs SDK 指南查证实现细节。需要具体接入步骤或 API 时，再选用技术 Skill。

| Skill            | 用途                                                     |
| ---------------- | -------------------------------------------------------- |
| `product-docs`   | 设计、编写、审查和维护产品文档。                         |
| `docs-site`      | 创建、维护或迁移独立文档站点。                           |
| `docs-framework` | 在自己的 Solid、React、Next.js 或 Astro 应用中渲染文档。 |
| `docs-sdk`       | 在程序中编译、发布或读取内容。                           |

## 使用已安装的 Skill [#use-the-installed-skill]

在负责该功能的项目或工作区中运行对应命令，在安装器中选择 Agent 客户端和安装范围。

```sh
npx skills@latest add LioRael/docs-sdk --skill product-docs
npx skills@latest add LioRael/docs-sdk --skill docs-site
npx skills@latest add LioRael/docs-sdk --skill docs-framework
npx skills@latest add LioRael/docs-sdk --skill docs-sdk
```

工作区需要多个 Skill 时，可以在 `--skill` 后传入多个名称。安装后，让当前会话中的 Agent 打开并遵循安装器显示路径中的 `SKILL.md`，例如 `.agents/skills/product-docs/SKILL.md`。在对应作用域的 `AGENTS.md` 记录选用的 Skill 和适用范围，供之后的会话发现。

Git 安装提供工作流程。API 和命令以使用方实际安装版本的文档、导出和类型声明为准。较早的版本可能使用不同的导入路径或命令。参见[供 Agent 读取的文档](/zh-CN/agent/documentation/)。

## 项目尚未建立时 [#before-a-project-exists]

选择 [Site](/zh-CN/site/agent-quick-start/)、[Framework](/zh-CN/framework/agent-quick-start/)或 [SDK](/zh-CN/sdk/agent-quick-start/) 的 Agent 快速入门。提示词会提供接入步骤和加载 Skill 的指令。手动接入请参考[安装指南](/zh-CN/get-started/installation/)。

离线工作时，将已安装的 Skill 目录和其中的参考资料一并保存在本地。
