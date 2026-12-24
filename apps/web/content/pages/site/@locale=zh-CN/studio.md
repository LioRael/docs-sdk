---
description: "在本地站点用 DevTools 直接编辑页面，检查布局并审阅 Autopilot 建议的修改。"
---

# 用 Docs Studio 编辑站点

在装有 Site 的可信项目中运行 Studio。它会在本机执行项目代码，请勿公开服务。先用项目的 `docs --help` 确认命令列表里有 `studio`，再运行以下命令。

```sh
docs studio --port 4173
```

打开终端打印的地址，通常是 `http://localhost:4173/__docs/studio`。浏览器会直接进入站点中的文档页。**Studio** 入口在页面底部的 DevTools 工具栏里。

## 编辑页面 [#pages]

如果项目装有私有包 `@docs-sdk-dev/editor`，Studio 会打开一篇手写的 Markdown 文档并进入 **Edit** 模式。点进段落直接修改，再点 **Save**，也可以按 ⌘S（macOS）或 Ctrl+S（Windows 和 Linux）。检查更新后的页面，用 `git diff` 核对文件。保存或切换文档后可以继续编辑。关闭 **Edit** 即可回到阅读模式。

公开版 Starter 提供 DevTools 源码面板。想在保存源码前预览修改，可以按以下步骤操作。

1. 打开 **Studio** → **Page** → **View source**。点 **Download source** 可以另存草稿。
2. 修改文件，点 **Preview changes**，核对差异和渲染后的 Markdown。
3. 点 **Save reviewed changes**，关闭 Studio 查看更新后的页面。如果其他人改过同一文件导致保存失败，先下载草稿，再重新加载源码，合并修改后重新预览。

新建指南时，打开 **Page** → **New page**，输入路径 `guide/next` 和标题，再依次点 **Review files** 和 **Create page**。Studio 会打开新页面。要追溯生成页面的数据来源，在 **Page** 中搜索该页，点 **Evidence**。

文件名旁的 **Page actions** 菜单（•••）提供移动和归档操作。**Move page** 会更新引用。读者仍需访问原地址时，请勾选 **Redirect the old URL**。**Archive page** 会列出即将消失的路由并检查断链。确认移除后，源文件会被删除，恢复副本保存在本机 `.docs-sdk/` 中。只要原路径尚未被占用，就可以通过 **Archived pages** → **Restore page** 恢复文件。

## 检查布局 [#design]

打开 **Page** → **Preview sizes**，在 **Fit**、**Desktop**、**Tablet** 和 **Phone** 之间切换。预览使用已保存的页面，先按所选的 CSS 宽度排版，再缩放到可用空间。点 **Full size** 查看原始大小。

关闭 Studio，退出 **Edit**，即可在 DevTools 中打开 [Theme](/zh-CN/site/appearance/) 或 **Config**，在原页面上预览改动后再保存。编辑模式下可以直接使用页面上的[布局控件](/zh-CN/site/navigation/)。如果导航或布局由代码动态生成，请修改原始配置。

## 审阅运行结果 [#review]

打开 **Studio** → **Review**。点 **Check now** 检查已保存的文件，或点 **New run** 填写需求和 `HEAD^` 等 Git 基准，再点 **Start review** 比较已跟踪的代码。

- **Review** 旁的数字只统计错误和警告。**Findings** 还包含普通提示。可按文件名或符号搜索，也可按严重程度筛选。点 **Open page** 打开对应文档，能匹配到可编辑段落时会直接选中。点 **View source** 可选中报告指出的源码行。如果审阅后文件有变动，请先核对选中的内容。
- 在下拉菜单里切换 **Coverage**、**Examples** 和 **Translations**，按主题查看结果。**Insights** 会显示[反馈批次](/zh-CN/agent/insights/)中已审阅的反馈。下载建议的回归问题，核对后再加入评估集。
- 在 **Changes** 查看检查结果和文件差异。审阅记录为 `ready` 时，选择 **Apply changes**，再点 **Write files**。打开 **History** 可查看历史记录。输入仍然匹配时，可以用 **Revert changes** 撤销。

启用 [Autopilot](/zh-CN/agent/autopilot/#proposal) 的可选功能前先检查 **Project**。启动 Studio 时传入 `--agent` 可以使用配置的服务，传入 `--allow-execute` 可以验证示例和运行项目检查。每次运行都要单独勾选。配置发生变化后，重新检查并重启 Studio 才能再次使用这些权限。

## 在本地构建 [#build]

打开 **Project** → **Build site**，再确认 **Build locally**。Studio 会根据保存的文件重新构建 `dist/site`。发布物不包含 Studio 及其写入接口。按[部署指南](/zh-CN/site/deploy/)把构建结果提供给读者。
