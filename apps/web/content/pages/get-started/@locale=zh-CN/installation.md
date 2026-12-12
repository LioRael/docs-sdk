---
description: "创建独立文档站，在 React 与 Solid 之间选择渲染器，或为现有应用添加文档。"
---

# 安装

请使用 Node.js 22.12 或更高版本。如果工作区已有指定的包管理器，请用它安装依赖，并保留对应的锁文件。

## 创建站点

在计划存放项目的父目录中运行：

```sh
npm create docs-sdk@latest handbook
cd handbook
npm install
npm run dev
```

在终端给出的地址下打开 `/guide/introduction/`。编辑并保存 `content/guide/` 下的介绍页，然后在同一目录运行：

```sh
npm run check
npm run build
```

使用静态托管时，部署 `dist/site/` 下的内容。若要用内置的 Site 服务器在收到请求时渲染页面，请阅读[部署站点](/zh-CN/site/deploy/#serve-the-site-at-request-time)。生成项目的 `package.json` 记录了兼容的软件包版本和可用命令。

## 用 React 创建独立文档站 [#react-site]

Site 默认使用 Solid 2 渲染。自 0.5.0 起，可以在第一条命令中指定 `--renderer react`。

```sh
npm create docs-sdk@latest handbook -- --renderer react
```

之后按上文步骤安装依赖并预览。React 模板会设置 `site: { renderer: "react" }`。如果应用自行管理路由，请使用 [Framework 宿主模板](/zh-CN/framework/hosts/)。

## 在现有仓库中添加文档

在仓库根目录运行同一个创建命令，把目标换成 `apps/handbook` 这样的**新目录或空目录**。如果现有工作区的匹配规则没有包含这个目录，请把它加入工作区。从工作区根目录安装依赖，再到文档项目目录运行它的脚本。保留原应用的入口、路由和构建脚本。

先将一篇真实的指南移到 `content/guide/`，保留原有标题。构建后打开页面检查。迁移已经公开的页面时，为原地址添加重定向。迁移其余页面前，请先阅读[部署指南](/zh-CN/site/deploy/)。

## 确认适用的版本

```sh
npm ls @docs-sdk-dev/site @docs-sdk-dev/cli
```

Agent 可按任务安装[官方 Skill](/zh-CN/agent/skills/)。使用已安装版本的手册、README 和公开类型确认可用接口。官网跟随源代码更新，可能领先于 npm 发布。[兼容性参考](/zh-CN/reference/compatibility/#release-behavior)对照了各 npm 版本和源码发行版。
