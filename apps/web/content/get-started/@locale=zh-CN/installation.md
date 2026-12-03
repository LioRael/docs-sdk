---
translatedFrom: "2d817d77405176504ae5b372fd8753d4e6880244f8b8f6ce67ed02e1f707700a"
description: "创建文档项目，或在现有应用旁添加文档。"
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

打开终端输出的地址。编辑并保存 `content/guide/` 下的介绍页，然后在同一目录运行：

```sh
npm run check
npm run build
```

使用静态托管时，部署 `dist/site/` 下的内容。若要用内置的 Site 服务器在收到请求时渲染页面，请阅读[部署站点](/zh-CN/site/deploy/#serve-the-site-at-request-time)。生成项目的 `package.json` 记录了兼容的软件包版本和可用命令。

## 在现有仓库中添加文档

在仓库根目录运行同一个创建命令，把目标换成 `apps/handbook` 这样的**新目录或空目录**。如果现有工作区的匹配规则没有包含这个目录，请把它加入工作区。从工作区根目录安装依赖，再到文档项目目录运行它的脚本。保留原应用的入口、路由和构建脚本。

先将一篇真实的指南移到 `content/guide/`，保留原有标题。构建后打开页面检查。迁移已经公开的页面时，为原地址添加重定向。迁移其余页面前，请先阅读[部署指南](/zh-CN/site/deploy/)。

## 确认适用的版本

```sh
npm ls @docs-sdk-dev/site @docs-sdk-dev/cli
```

如果使用编码 Agent 协助安装，请加载[当前 CLI 随附的官方 Skill](/zh-CN/agent/skills/)，并参考同一安装版本自带的 README、脚本和类型声明。官网按源码更新。各软件包的使用边界及独立 Reader 的说明见[兼容性参考](/zh-CN/reference/compatibility/)。
