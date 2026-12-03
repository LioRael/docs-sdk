---
translatedFrom: "ba24b33664516511df00660a0b67107a579be532775902383f4cb2d5759bef5a"
description: "发布当前修订版，包括 Markdown、重定向页面、静态资源及搜索索引。"
---

# 部署站点

构建前，将 `site.url` 设置为站点的公开地址。若部署在项目 URL 的子路径下，地址要包含路径前缀，例如 `https://example.org/handbook/`。编译器会据此生成规范链接、其他语言版本链接和站点地图。

## 发布静态文件 [#publish-static-files]

在文档项目中运行：

```sh
docs validate
docs check
docs build
docs verify
docs preview
```

从预览中打开一个深层页面并刷新。点击一个标题链接，搜索一项任务，并打开 `llms.txt`。如果移动过路由，也要测试旧地址。

### 上传发布物

发布 `dist/site` 的**内容**。该路径指向 `dist/revisions` 下的当前修订版。若上传工具将符号链接本身打包，可能上传空站点，或上传一个目标只存在于构建机上的链接。在干净的 CI 工作目录中，将发布物复制到新的上传目录，并让静态托管服务使用该目录。

```sh
cp -RL dist/site dist/deploy
```

配置托管服务为目录地址返回索引页，并在找不到页面时返回 `404.html`。将所有缺失路由交给客户端回退到首页可能掩盖问题。一次部署应包含同一次构建的全部文件，让清单、搜索分片和 Markdown 保持一致。回滚时，使用托管服务的部署回滚功能恢复一份完整的旧修订版。

## 在请求时渲染站点 [#serve-the-site-at-request-time]

当路由由 Docs SDK 接管，且你部署的是 Node 进程时，使用 Site 服务。先确认项目中的 `docs --help` 列出了构建选项 `--ssr` 和 `start` 命令。

在安装了 CLI 且包含页面的文档项目内，构建服务端发布物并启动它：

```sh
docs build --ssr
docs start --host 127.0.0.1 --port 4173
```

在另一个终端请求一条真实路由。例如，项目中有恢复指南时可运行 `curl -fsS http://127.0.0.1:4173/guide/recovery/`。HTML 响应中应包含标题和正文。再用浏览器打开地址，检查链接、资源和搜索。

服务也会响应 Agent 的 Markdown 请求。如果请求的 `Accept` 头中 `text/markdown` 的优先级不低于 HTML，同一路由会返回已发布的 Markdown，`Content-Location` 会指向对应的 Markdown 文件。浏览器仍会收到 HTML。所有页面响应都按 `Accept` 区分，以便缓存分别保存两种格式。可运行 `curl -fsS -H "Accept: text/markdown" http://127.0.0.1:4173/guide/recovery/` 试用。`docs dev` 的响应方式相同。静态托管无法按请求头选择格式，Agent 可直接读取 `/content/<route>index.md` 或 `llms.txt`。受[访问控制](/zh-CN/site/access/)保护的页面继续遵循原有响应规则。

容器部署时，在构建阶段运行 `docs build --ssr`，并从文档项目目录执行 `docs start --host 0.0.0.0` 启动。通过宿主的 `PORT` 环境变量提供端口，或显式传入 `--port`。使用 Node.js 22.12 或更高版本。可以直接在构建目录中启动。如果部署到其他环境，请带上同一次构建的以下内容：

- 保持 `dist/site/` 路径，并在复制时跟随符号链接复制实际内容。
- SSR 构建输出的 `serverDirectory`，位于 `dist/server/<buildRevision>/`。
- 与之匹配的 Site CLI 及已安装的运行时依赖。

从包含 `dist/` 的项目目录启动。SSR 构建也可以为静态源站提供公开文件。如果项目启用了[访问控制](/zh-CN/site/access/)，请将对应的服务端目录保存在私有存储中，并将受保护内容的请求转发给 Site 服务。

需要在已有应用中渲染文档时，使用它的 [Framework SSR 路由](/zh-CN/framework/rendering/#render-a-guide-on-the-server)。应用可以共用同一份访问定义和会话存储。

如果还在决定采用哪种部署方式，可以先看[发布方式指南](/zh-CN/site/deployment-guides/)。
