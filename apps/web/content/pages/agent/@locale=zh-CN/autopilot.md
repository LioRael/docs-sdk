---
description: "对比代码和指南，审阅通过检查的修改，写入或恢复你核对过的文件。"
---

# 用 Docs Autopilot 复核变更

API、安装命令或公开路由变化时，运行 Autopilot 生成一份本地审阅记录。由你决定是否应用，再构建站点或提交拉取请求。也可以在 [Docs Studio](/zh-CN/site/studio/#review) 中查看逐文件差异。

## 复核一次发版 [#review]

在可信项目中，用 `docs --help` 确认已安装的 CLI 包含 `autopilot`。进入文档根目录，选一个本地已有的 Git 标签或提交作为基准。

```sh
docs autopilot init
docs autopilot run --since HEAD^
docs autopilot history --limit 5
```

`init` 只在文件不存在时创建 `docs.autopilot.json`。请检查其中的模式和路径。省略 `--since` 和 `--code` 时，只检查当前文档。使用 `--since` 时，Autopilot 会比较基准提交与当前项目中 Git 已跟踪的文件，包括尚未提交的修改。未跟踪的新代码不会参与比较。

例如，公开包从 `1.0.0` 升级到 `1.1.0` 时，检查 `npm install my-kit@1.0.0` 的修改建议，并确认新版本已在你使用的注册表上线。删除 TypeScript 属性后，检查引用它的页面。为文件内新增的声明写文档前，先确认包是否对外导出。对于 OpenAPI 或 Swagger JSON，核对发生变化的方法和路径。

将命令输出的完整审阅 ID 赋给 `review`，先看差异和检查结果，再写入文件。

```sh
docs autopilot show "$review"
docs autopilot apply "$review"
git diff
```

仅 `ready` 可以应用。`review` 表示有待复核的发现，但没有补丁。`clear` 表示没有发现问题。`fail` 表示必要检查未通过，按提示修正后重新运行。如果审阅后源文件、配置或所比较的代码有变化，先检查现有文件，再生成新记录。

文件仍与写入结果一致时，可以用 `docs autopilot revert "$review"` 撤销。重复已完成的操作会返回 `already_current`。在 Docs SDK 项目中，运行 `docs build` 将修改构建为本地发布物。请勿公开或提交 `.docs-sdk/`，审阅记录和恢复日志可能含有完整源码。

## 确认引用仍然准确 [#references]

比较已跟踪的代码后，打开[原位审阅](/zh-CN/site/studio/#in-page)，或运行 `docs autopilot references "$review" --json`。对照声明，逐处核对 `locations` 列出的引用。例如，函数新增可选参数后，省略该参数的调用示例可能仍然正确。

确认页面无需修改后，把同一条记录的 `finding` 和 `fingerprint` 分别赋给同名变量。保存的报告中，`finding` 从 0 开始计数。源码行号和列号从 1 开始。

```sh
docs autopilot acknowledge "$review" "$finding" "$fingerprint"
```

加上 `--undo` 可以撤销确认。命令只更新本机的 `.docs-sdk/autopilot/decisions.json`。同一文件中的引用段落和相关代码变更仍然一致时，下次审阅会沿用确认结果，行号变化不影响判断。每个语言版本单独确认。如果某个编号出现在 `outdated` 中，请核对当前文件后重新比较。

## 选择输入 [#inputs]

Docs SDK 项目使用 `sdk` 模式。它检查编译结果、契约和[派生版本](/zh-CN/site/editions/)，也能根据已验证的重定向修复链接。配置了访问策略的项目会禁用自动编辑和 Agent 请求。要[对比语义变化](/zh-CN/agent/maintenance/)，传入 `--against <publication> --baseline-pin <inventory-digest>`。仅传 Git 基准时，如果找不到唯一匹配的发布物，可能跳过语义比较。

已有的 Markdown 或 MDX 项目可使用 `markdown` 模式，包括 Fumadocs、Docusaurus 和 VitePress。以下配置只允许修改 `docs/` 下的文件，并登记一个位于同级目录的代码仓库。

```json title="docs.autopilot.json"
{
  "schemaVersion": 1,
  "mode": "markdown",
  "include": ["docs"],
  "ignore": ["docs/history"],
  "repositories": ["../app"]
}
```

运行 `docs autopilot run --code ../app --since HEAD^`。多个仓库使用相同的基准名称时，可以重复传入 `--code`。省略 `--since` 会盘点选中的代码。每个代码来源一次最多处理 500 个受支持的文件。项目较大时，缩小目录范围或选择更新的基准。

`include` 和 `ignore` 接受文件路径或目录前缀。Markdown 模式检查目标以 `.md` 或 `.mdx` 结尾的相对链接。请用宿主自己的构建验证生成的路由、组件导入和渲染。要在候选文件的临时副本中执行可信检查，添加 `"checks": [["npm", "run", "build"]]` 并传入 `--allow-execute`。确保所需的依赖可用。跳过已配置的检查会阻止应用修改。

## 提交修改建议 [#proposal]

可以在 CLI 外使用编程 Agent，通过参数传入建议，无需配置服务。下面示例中的原句必须恰好出现一次。

```sh
docs autopilot run --proposal '{"summary":"Update the preview command","edits":[{"file":"docs/start.md","find":"Run npm start.","replace":"Run npm run dev.","reason":"The project now declares the dev script."}]}'
```

每项修改都在自动修复后的文本中匹配一次，范围不能重叠。只有新建 `.md` 文件时才允许 `find` 为空，此时用一项修改提供文件全文。除文件差异外，也用 `git status` 检查新增路径。

要让 Autopilot 请求修改建议，请配置以下一种方式并传入 `--agent`。用 `--request` 描述对读者的影响。省略 `--agent` 时，请求只作为审阅备注。

- 将 `agent.command` 设为参数数组，例如 `["my-docs-adapter", "suggest"]`。可信的本地程序从标准输入读取包含 `system` 和 `evidence` 的 JSON 对象，只向标准输出写入建议 JSON。它在临时目录中运行，拥有当前进程权限。
- 也可以把 `agent.model` 设为模型名称，将 `DOCS_AUTOPILOT_ENDPOINT` 指向可信的聊天补全接口。使用 HTTPS 或本机回环 HTTP。需要密钥时，通过环境变量 `DOCS_AUTOPILOT_API_KEY` 提供。

先审查文档和代码来源。服务会收到选中页面的全文、请求和相关证据，请缩小范围以排除私密内容。每次输入默认上限为 256 KiB。记录会列出发送的页面、略过的数量、尝试次数和输入字节数。候选修改检查失败时，最多再尝试一次。

## 检查示例和反馈 [#checks]

在 Docs SDK 站点中，`--examples --allow-execute` 会针对当前项目运行可信的[示例检查](/zh-CN/agent/validation/)。要将已审阅的反馈转化为回归问题，使用 `--insights feedback.json` 传入与当前构建匹配的 [Insights 批次](/zh-CN/agent/insights/)。用 `--json` 查看 `feedback.dataset`。

运行 `docs guide --topic autopilot` 查看操作名称。本地 MCP 客户端使用 `docs mcp --topic autopilot --no-project-code` 可以列出和查看已有审阅记录，包括文件全文。只有需要生成或应用修改时，才应向可信客户端授予写入权限。

[GitHub Actions 示例](https://github.com/LioRael/docs-sdk/blob/main/examples/autopilot/github-actions.yml)先使用只读仓库权限检查可信的 npm 项目，再由独立任务验证补丁并创建草稿拉取请求。启用前请检查路径和权限，限制工作流摘要和产物的访问范围。工作流不会自动合并。
