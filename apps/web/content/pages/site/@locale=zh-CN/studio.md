---
description: "在本地编辑源文件，按不同屏幕宽度预览站点，并审阅建议修改。"
---

# 用 Docs Studio 编辑站点

在已安装 Site 的可信 Docs SDK 项目中，用 `docs --help` 确认项目的 CLI 包含 `studio`，然后运行以下命令。

```sh
docs studio --port 4173
```

打开终端打印的 Studio 地址，通常是 `http://localhost:4173/__docs/studio`。Studio 在你的电脑上运行项目代码，仅通过本机回环地址接受编辑请求。请勿公开该服务。使用 Studio 无需账号或模型。

## 编辑页面 [#pages]

1. 在 **Pages** 选择手写页面，编辑源码。点击 **Download source** 可以另存一份草稿。
2. 点击 **Preview changes**，核对原文、修改和渲染结果。检查失败时，修正源码再预览。
3. 点击 **Save reviewed changes**。在编辑器或 `git diff` 中检查文件。如果有人在此期间修改了同一文件，先保留草稿，再重新打开页面，合并修改后重新预览。

新建指南时，选择 **New page**，输入路径 `guide/next` 和标题，再依次点击 **Review files** 和 **Create page**。在默认项目中，文件位于 `content/pages/guide/next.md`。如果页面由程序生成，请追溯到负责生成它的模板或数据文件。

使用 **Move page** 移动页面并更新引用。如果读者仍需要原有公开链接，请勾选 **Redirect the old URL**。**Archive page** 会列出即将消失的路由并检查断链。确认移除后，源文件会被删除，恢复副本保存在本机 `.docs-sdk/` 中。如果原路径尚未被占用，可以在 **Archived pages** 中恢复。长期备份请使用版本控制。

## 检查布局 [#design]

选择 **Visual editor** 或进入 **Design**。在 **Fit**、**Desktop**、**Tablet** 和 **Phone** 之间切换。站点会按所选的 CSS 宽度排版，再按工作区大小缩放预览。用 **Full size** 查看未缩放的页面。

在 **Theme** 中试用字体、颜色或圆角。**Layout** 打开站点配置编辑器。通过 **Config source** 检查配置源码。离开前先保存或放弃修改。项目启用行内编辑时，还可以选择 **Edit page**。

## 审阅运行结果 [#review]

在 **Overview** 点击 **New run**。输入 `HEAD^` 等 Git 基准可以比较已跟踪的代码。留空则检查当前文档。点击 **Start review** 开始。

- **Inbox** 旁的数字只统计错误和警告。打开后还能看到普通提示。可按严重程度筛选，也可搜索文件名或符号。若有本地源文件和行号，点击 **Open page** 会选中对应行。如果审阅后有人改过文件，请先核对选中的内容。
- **Coverage**、**Examples** 和 **Translations** 按主题列出检查结果。**Knowledge** 提供项目页面和检查工具的入口。
- 在 **Changes** 查看检查结果和文件差异。审阅记录为 `ready` 时，选择 **Apply changes**，再点击 **Write files**。**Runs** 可以重新打开历史记录。输入仍然匹配时，可以使用 **Revert changes** 撤销。
- 提供[反馈批次](/zh-CN/agent/insights/)后，**Insights** 会显示已审阅的反馈。下载建议的回归问题，核对后再加入评估集。

启用 [Autopilot](/zh-CN/agent/autopilot/#proposal) 前先检查 **Settings**。启动 Studio 时传入 `--agent` 可以使用配置的服务，传入 `--allow-execute` 可以验证示例和运行项目检查。每次运行时还需单独勾选。如果配置发生改变，重新检查并重启服务后才能再次使用这些权限。

## 在本地构建 [#build]

点击 **Build site**，再确认 **Build locally**。Studio 会根据保存的文件重新构建 `dist/site`。发布物不包含 Studio 及其写入接口。按[部署指南](/zh-CN/site/deploy/)把构建结果提供给读者。
