import { inlineSource } from "@docs-sdk-dev/core/sources"
import { createMcpServer, operations, toolName } from "@docs-sdk-dev/cli"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { apiModules } from "./api-modules.js"

const source = "docs-sdk-official"
const template = defineTemplate<{ body: string }>({
  id: "official-reference-index",
  source,
  revision: "1",
  sections: { body: ({ data }) => markdown(data.body) },
})

export default defineExtension({
  id: "official/reference-index",
  version: "1",
  collections: [
    defineCollection({
      id: "official-api-index",
      scope: "reference/api",
      template,
      from: inlineSource(() =>
        (["en", "zh-CN"] as const).map((locale) => {
          const chinese = locale === "zh-CN"
          const prefix = chinese ? "/zh-CN" : ""
          return {
            id: "module-index",
            dimensions: { locale },
            title: chinese ? "公开模块索引" : "Public module index",
            description: chinese
              ? "按确切的软件包和导入路径查找声明。"
              : "Find a declaration by its exact package and import path.",
            data: {
              body: [
                chinese
                  ? "这些声明对应构建本手册的源码发行版。将这里的导入路径用于 npm 安装前，请先核对[发布版本兼容性](/zh-CN/reference/compatibility/)。"
                  : "These declarations describe the source distribution used to build this manual. Check [release compatibility](/reference/compatibility/) before using an import in an npm installation.",
                chinese ? "| 导入路径 |" : "| Import path |",
                "| --- |",
                ...Object.entries(apiModules).map(
                  ([specifier, { id }]) => `| [\`${specifier}\`](${prefix}/reference/api/${id}/) |`,
                ),
              ].join("\n"),
            },
          }
        }),
      ),
    }),
    defineCollection({
      id: "official-operation-index",
      scope: "reference/cli",
      template,
      from: inlineSource(() => {
        const defaultTools = createMcpServer({ root: ".", allow: ["read"] }).tools()
        const defaults = new Set(defaultTools.map((tool) => tool.name))
        const readTools = createMcpServer({ root: ".", advanced: true, allow: ["read"] }).tools()
        const reads = new Set(readTools.map((tool) => tool.name))
        return (["en", "zh-CN"] as const).map((locale) => {
          const chinese = locale === "zh-CN"
          return {
            id: "operations",
            dimensions: { locale },
            title: chinese ? "操作与本地 MCP 工具" : "Operations and local MCP tools",
            description: chinese
              ? "查找内置操作、对应的 MCP 名称和所需权限。"
              : "Find built-in operations, their MCP names and required permissions.",
            data: {
              body: [
                chinese
                  ? "在安装了 CLI 的项目中运行 `docs operations`，可查看输入和输出 schema。将操作 ID 传给 `docs op`，或直接在 MCP 客户端使用工具名。"
                  : "Run `docs operations` in the installed project to read the input and output schemas. Pass the operation ID to `docs op`, or use the tool name in an MCP client.",
                "",
                chinese
                  ? "默认模式提供 Context 和 Check。`--advanced` 启用只读高级模式，`--advanced --allow read,write` 额外开放写入工具。服务器可进一步限制项目代码执行。启用的扩展也可以在高级模式中添加操作。"
                  : "The default profile exposes Context and Check. The advanced profile is read-only with `--advanced` and grants write tools with `--advanced --allow read,write`. A server can further restrict project-code execution. Enabled extensions can add extra operations to the advanced profile.",
                "",
                chinese
                  ? "| 操作 | MCP 工具 | 本地模式 | 写入内容 |"
                  : "| Operation | MCP tool | Local profile | Writes |",
                "| --- | --- | --- | --- |",
                ...operations.map((operation) => {
                  const name = toolName(operation.id)
                  const profile = defaults.has(name)
                    ? chinese
                      ? "默认"
                      : "Default"
                    : reads.has(name)
                      ? chinese
                        ? "高级"
                        : "Advanced"
                      : chinese
                        ? "有写权限的高级模式"
                        : "Advanced with write permission"
                  const writes = operation.changes.map((value) => `\`${value}\``).join(", ")
                  return `| \`${operation.id}\` | \`${name}\` | ${profile} | ${writes || (chinese ? "无" : "None")} |`
                }),
              ].join("\n"),
            },
          }
        })
      }),
    }),
  ],
})
