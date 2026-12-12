---
description: "把已有的 Markdown 指南随 npm 包一起发布，让 Agent 离线读取当前安装版本的说明。"
---

# 随 npm 包发布指南

已有 README 或静态 Markdown 的项目可以保留原来的网站。在打包阶段调用 `@docs-sdk-dev/cli/dependency` 的 `embedPackageDocs`，使用方就可以按名称读取指南。库本身无需增加运行时依赖。

## 准备发布目录 [#prepare-the-package]

将 CLI 安装为开发依赖。每次构建都准备一个**全新的暂存目录**，例如 `dist/package/`。在里面放入发布用的 `package.json`、公开的 `README.md` 和运行时文件。确认包的入口路径相对于该目录有效，然后在执行 `npm pack` 前运行以下脚本。

```js title="prepare-guides.mjs"
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"

const release = await embedPackageDocs({ directory: "dist/package" })
console.log(release.software, release.inventoryRevision)
```

```sh
node prepare-guides.mjs
npm pack ./dist/package --ignore-scripts
```

默认导出 `setup` 保留 `README.md` 的原始字节。函数把发布物写入 `docs/<inventoryRevision>/`，在暂存目录的包清单中加入 `docsSdk` 声明，并按需更新 `files` 列表。如果包清单已有声明，函数会停止。下次打包前请重新准备暂存目录。

仅选择允许公开的文件。函数会原样复制 Markdown，包括 frontmatter。它不会执行站点配置、展开 MDX 或打包链接的资源。如需单独导出章节、发布语义事实或处理有访问限制的内容，请使用[文档模块](/zh-CN/sdk/publication/)。

## 提供多份指南和译文 [#offer-multiple-guides-and-translations]

准备好以下公开文件后，用这段代码替换上面的调用。每份按语言区分的指南都必须提供默认语言，未指定 `defaultLocale` 时为 `en`。

```js
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"

await embedPackageDocs({
  directory: "dist/package",
  guides: {
    setup: { en: "README.md", "zh-CN": "README.zh-CN.md" },
    migration: "manual/upgrade.md",
  },
})
```

## 验证已安装的指南 [#verify-the-installed-guide]

在另一个装有 Docs SDK CLI 的项目中安装打包得到的 tarball。进入这个项目，把 `@acme/widget` 换成实际包名后执行以下命令。

```sh
docs context --package @acme/widget --export setup --from . --json
docs context --package @acme/widget --export setup --context '{"locale":"zh-CN"}' --json
```

确认返回状态为 `exact`，软件版本与安装版本一致，`value.markdown` 中包含原文。核对 `inventoryRevision` 与打包时的输出。导出名称不存在时返回 `not-found`。包清单缺少 `docsSdk` 声明时返回 `declaration-missing`。压缩包遗漏对应的发布目录时返回 `publication-missing`。

通过这个函数打包的 Docs SDK 发布包提供 `setup` 导出。附带手册的包还提供 `guides` 索引。安装 React 适配器后，可执行 `docs context --package @docs-sdk-dev/react --export setup`。要比较两个安装版本的指南，请参阅 [Linker](/zh-CN/sdk/linker/)。
