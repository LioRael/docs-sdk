---
translatedFrom: "de2bf2dc6589325d74a84b398298a506ed0837e58f210c4017e988b5c53a7fcd"
description: "为文档的每种语言或发行版本发布独立的规范地址。"
---

# 发布多语言和多版本文档

同一份文档的各个版本应共享同一个文档标识。以把一篇安装指南翻译成简体中文为例，先创建以下两个文件：

```text
content/pages/cli/@locale=en/install.md
content/pages/cli/@locale=zh-CN/install.md
```

这两个文件都对应 `cli/install`，路由会区分语言。如果安装步骤还随软件发行版本变化，可以再加一层 `@version=v2` 目录。如果译文使用不同的文件名，请在其 frontmatter 中设置 `id: install`，以保留同一个文档标识。

在配置中声明读者可以选择的语言和默认语言：

```ts
import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: defineDimensions({
    locale: { values: ["en", "zh-CN"], default: "en" },
  }),
})
```

可以用 `scopes[scope].dimensions` 将声明限定在某个栏目。如果只有一篇指南有多个版本，可以在该文档上单独声明。版本切换器会链接到实际发布的版本。

## 核对译文

运行 `docs translations --locale zh-CN`，查看缺少译文或需要复核的页面。根据报告中的原文核对译文，再将原文修订号写入译文 frontmatter 的 `translatedFrom`。之后运行 `docs check` 就可以发现已落后于原文的译文。

npm 与 Bun 选项卡通常只切换同一篇文档里的命令。可以将它绑定到[阅读偏好](/zh-CN/framework/rendering/)，让读者在页面内切换包管理器。
