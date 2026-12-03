---
translatedFrom: "f8764e07e61797d503242b5daf5b99fb3d29914e5856089cd2269771d6abbf3e"
description: "读取已安装的手册，或查询特定产品的发布物。"
---

# 供 Agent 读取的文档

## 在 Docs SDK 项目上工作 [#work-on-a-docs-sdk-project]

从使用 Docs SDK 的应用包目录开始。打开 `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md` 中的官方 Skill，并按任务对应的参考资料操作。较早版本没有 Skill 时，阅读那个版本自带的 README、指南和声明文件。CLI 同时提供简明命令指南 `llms.txt` 和链接到对应版本手册的 `docs/index.md`。打开与改动有关的页面，并从应用所在的同一工作区解析已安装包的版本。如果官网描述的 API 更新，以已安装的软件包导出和声明为准。

## 回答有关产品的问题 [#answer-a-question-about-your-product]

站点构建会提供 `llms.txt`、Markdown 和清单。清单把文档标识映射到路由和产物。主题明确时可以直接读取 Markdown 页面。Node Site 服务器收到带有 `Accept: text/markdown` 的公开页面请求时，会在相同 URL 返回 Markdown。静态部署可以直接提供构建输出的 Markdown 文件。需要跨主题回答时，先构建，再用项目的本地 CLI 查询。

```sh
docs context "How do I install the command line tools?"
```

Context 返回发布物中匹配的内容和出处。如果某项能力通过软件包的文档导出分发，从它的实际使用方解析。

```sh
docs context --package @docs-sdk-dev/cli --export installation --from .
```

包必须声明这个导出。旧版如果没有声明，仍可读取它随包安装的文件。

## 将页面交给助手 [#bring-a-page-to-an-assistant]

站点主题组合了[页面操作](/zh-CN/site/appearance/#添加页面操作)时，页面标题下或页内目录下方会显示 **Copy page**、**Open in ChatGPT** 和 **Open in Claude**。复制操作取得页面发布后的 Markdown。助手链接会请助手从站点读取该 Markdown。也可直接给出 `/content/<route>index.md` 下的页面 Markdown，或用 `llms.txt` 提供整站入口。

## 连接 Agent 客户端 [#connect-an-agent-client]

配置 MCP 客户端，用 `mcp --root /absolute/path/to/project` 启动已安装的 `docs` 命令。默认工具提供 Context 和 Check。Check 可以执行受信任的本地项目代码。可用模式见 [CLI 参考](/zh-CN/reference/cli/)。如果当前版本支持远程读取，还可通过 `docs mcp --remote <site-url>` 向客户端提供已部署的发布物。
