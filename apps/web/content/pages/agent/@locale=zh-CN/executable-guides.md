---
description: "直接验证教程里的代码块，用同一套交互步骤检查 Solid 和 React 示例。"
---

# 验证教程

在读者实际使用的代码块上加标记，用项目安装的 CLI 和 Site 验证 Markdown 文件。正常构建只发布教程。请仅在可信项目中运行验证。

## 检查发布结果 [#tutorial]

把下面的内容保存到项目根目录的 `publish.md` 中。保留代码块起始行上的标记。

````md
新建一篇恢复备份的指南。

```md title="content/pages/guide/restore.md" docs-write
# 恢复备份

恢复归档前，请先验证校验和。
```

检查链接，然后构建站点。

```sh docs-run
docs validate
```

```sh docs-run
docs build
```

检查两种格式中是否都包含这条提示。

```json docs-expect
{ "file": "guide/restore/index.html", "contains": "请先验证校验和" }
```

```json docs-expect
{ "file": "content/guide/restore/index.md", "contains": "请先验证校验和" }
```
````

运行教程，确认报告返回 `status: "pass"`。

```sh
docs verify-guide publish.md --allow-execute --json
```

CLI 会在 `.docs-sdk/` 中创建临时项目，运行结束后清理。验证器按顺序读取顶层代码块。写入步骤会替换临时项目 `content/` 下指定的 Markdown 页面。每个运行步骤只接受上面两条命令中的一条。验证器不会启动 Shell 或安装依赖。检查步骤使用相对于临时发布目录的路径，在通过完整性验证的 HTML、Markdown 或 JSON 文件中查找指定文本。每次修改页面后都要重新构建。

失败时，命令返回非零退出码。按报告中的源文件行号找到第一个失败的步骤。后续步骤会标为跳过。报告还包含教程摘要、Node 和 CLI 版本以及构建修订号。要确认下次使用相同教程，把文件的 SHA-256 传给 `--expected-digest`。项目代码和依赖需要单独审查。

## 跨框架验证同一组交互 [#interactions]

[可执行教程示例](https://github.com/LioRael/docs-sdk/tree/main/examples/executable-guides)提供了 Solid 和 React 两版标签页。在工作区安装 Playwright 和 Chromium，在示例目录中构建当前站点并运行交互验证。

```sh
docs build
docs verify-guide behavior.md --allow-execute --json
```

在 `json docs-interact` 代码块中指定已注册的示例。验证器会在项目已发布的页面上逐个检查该示例的所有变体。下面的示例选择 Author 标签并检查面板内容。

```json
{
  "example": "audience-tabs",
  "actions": [
    { "action": "click", "role": "tab", "name": "Author" },
    { "action": "text", "role": "tabpanel", "value": "Edit a source page" }
  ]
}
```

操作按无障碍角色定位已挂载示例内的控件。若有多个匹配项，提供完整的无障碍名称。使用 `click` 点击、`press` 发送按键、`fill` 填入字符串。可用 `visible`、`hidden`、`focused` 和 `text` 检查可见性、焦点和文本。至少包含一次可见性正向检查、焦点检查或文本检查。修改项目后重新构建。在报告的 `steps[].variants` 中查看各框架的源码位置、上下文、浏览器版本和结果。未挂载示例或跳过浏览器检查都会导致验证失败。
