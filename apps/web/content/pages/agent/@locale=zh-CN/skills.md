---
translatedFrom: "3055ccc6462d6623309388e1678708bb2e13912641582647b55cc80eb9d2b6da"
description: "从与项目版本一致的 npm 包加载官方 Docs SDK Skill。"
---

# 安装 Docs SDK Skill

官方 `docs-sdk` Skill 随 `@docs-sdk-dev/cli` npm 包提供。从负责项目构建的 CLI 安装目录加载，以确保说明与命令行程序的版本一致。

## 使用已安装的 Skill [#use-the-installed-skill]

从文档工作区查看已安装版本。

```sh
npm ls @docs-sdk-dev/cli
```

让 Agent 打开 `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`。如果依赖被提升到上层目录，使用实际安装该 CLI 的工作区路径。Agent 可以直接读取 Skill，按需打开它引用的资料。

如果客户端从 `.agents/skills` 发现 Skill，请把整个目录以及其中的引用资料复制过去。在同时包含项目和 CLI 安装的目录执行下面的命令。依赖发生提升时，请调整源路径。

```sh
mkdir -p .agents/skills
cp -R node_modules/@docs-sdk-dev/cli/skills/docs-sdk .agents/skills/
```

重新加载客户端，确认它所加载的 Skill 和 CLI 版本。SDK 升级后，应指向新的安装包或刷新复制的目录。在 `AGENTS.md` 中添加 Skill 指引时，保留已有项目说明。

接入 Framework 时，先在 [Framework Agent 快速入门](/zh-CN/framework/agent-quick-start/)中选择应用框架，再复制任务。Skill 从同一已安装的 CLI 加载，并引导 Agent 查阅适用的适配器契约。

## 项目尚未建立时 [#before-a-project-exists]

新项目可以在创建脚手架前先从 npm 包读取 Skill。在空的临时目录运行以下命令。

```sh
archive=$(npm pack --silent @docs-sdk-dev/cli)
tar -xzf "$archive"
cat package/skills/docs-sdk/SKILL.md
```

然后按对应版本的[安装指南](/zh-CN/get-started/installation/)操作。完成安装后使用项目内的副本。如果旧包没有随附 Skill，使用那个确切版本的 README、随包 Markdown、CLI 指南和导出类型。
