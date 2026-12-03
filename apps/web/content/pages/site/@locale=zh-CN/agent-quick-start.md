---
translatedFrom: "58067200d847fa0fb2be57610a7833b151c2540c63571369a8f780afb6c8ae05"
description: "复制提示词，让 Agent 编写备份恢复指南并验证发布后的 Docs Site。"
---

# Docs Site Agent 快速入门

复制下面的提示词，让 Agent 编写一篇从每日备份恢复数据的指南，并验证发布后的 HTML 和 Markdown。也可以把备份流程替换成你项目中的实际任务。

```text
在 Docs Site 中编写一篇指南，说明如何从一份每日备份恢复数据。
进入文档所属的项目，查看包清单、锁文件、脚本和项目说明。打开已安装的
@docs-sdk-dev/cli 随包提供的 docs-sdk Skill，按 Site 流程操作。如果还没有
项目，先查看发行版本，再创建该版本支持的 Site 项目。

从代码库核实实际的恢复命令和前置条件。新增或更新一篇指南，遵循现有导航
约定。运行项目的检查和构建。打开已发布的路由，点击恢复步骤的标题链接，
并读取对应的 Markdown 文件。报告路由、已安装的版本和检查结果。
```

新项目请参考[安装指南](/zh-CN/get-started/installation/)。已有项目可在 CLI 包内打开与 `skills/docs-sdk/SKILL.md` 配套的 `docs/index.md`，然后按[开发和预览站点](/zh-CN/site/development/)检查将由部署提供的文件。站点受访问控制保护时，也应要求 Agent 分别验证获准和被拒绝的请求。
