---
description: "安装适合所用产品的官方 Docs SDK Skill，并读取与项目版本匹配的文档。"
---

# 安装 Docs SDK Skill

按要交给 Agent 的工作选择 Skill。

| Skill            | 用途                                              |
| ---------------- | ------------------------------------------------- |
| `docs-site`      | 创建、维护或迁移独立文档站点。                    |
| `docs-framework` | 在自己的 Solid、React 或 Next.js 应用中渲染文档。 |
| `docs-sdk`       | 在程序中编译、发布或读取内容。                    |

## 使用已安装的 Skill [#use-the-installed-skill]

在负责该功能的项目或工作区中运行对应命令，在安装器中选择 Agent 客户端和安装范围。

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-site
npx skills@latest add LioRael/docs-sdk --skill docs-framework
npx skills@latest add LioRael/docs-sdk --skill docs-sdk
```

工作区用到多个产品时，可以在 `--skill` 后传入多个名称。安装后，让当前会话中的 Agent 打开并遵循安装器显示路径中的 `SKILL.md`，例如 `.agents/skills/docs-site/SKILL.md`。在对应作用域的 `AGENTS.md` 记录产品和 Skill，供之后的会话发现。

Git 安装提供工作流程。API 和命令以使用方实际安装版本的文档、导出和类型声明为准。较早的版本可能使用不同的导入路径或命令。参见[供 Agent 读取的文档](/zh-CN/agent/documentation/)。

## 项目尚未建立时 [#before-a-project-exists]

选择 [Site](/zh-CN/site/agent-quick-start/)、[Framework](/zh-CN/framework/agent-quick-start/)或 [SDK](/zh-CN/sdk/agent-quick-start/) 的 Agent 快速入门。提示词会提供接入步骤和加载 Skill 的指令。手动接入请参考[安装指南](/zh-CN/get-started/installation/)。

离线的 Site 工作区如果已经安装 CLI，可读取该版本随包提供的 `skills/docs-site/SKILL.md`。手动安装到 Agent 时，请一并复制目录里的参考资料。
