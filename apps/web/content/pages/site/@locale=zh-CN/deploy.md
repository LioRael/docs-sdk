---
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

按部署平台整理当前发布物。命令会返回上传目录、构建修订号和发布物清单的 SHA-256。

```sh
docs deploy static
docs deploy verify static
```

将 `publicDirectory` 中的文件部署到配置的 URL 前缀。如果托管平台用上传目录的结构来决定 URL 前缀，请上传返回的 `directory` 下的 `public/`。为目录地址配置索引页，并为不存在的路由返回 404。一次部署应上传全部文件，确保搜索、HTML 和 Markdown 使用同一修订版。

用 `--revision <build-sha256>` 指定要准备或校验的构建。用 `docs history` 查找旧修订版，再使用托管平台的回滚功能恢复对应的完整部署。

## 准备 Vercel 或 Cloudflare 部署产物 [#prepare-vercel-or-cloudflare]

```sh
docs deploy vercel
docs deploy cloudflare
```

Vercel 的 `.vercel/output` 位于返回的 `directory` 下。从该目录运行 `vercel deploy --prebuilt`。Cloudflare 的 `wrangler.jsonc` 与资源目录同级。从该目录运行 `wrangler deploy --name <your-worker>`。上传前，用相同的目标和参数运行 `docs deploy verify`。

加上 `--hybrid` 后，公开页面可在同一 URL 返回 HTML 或 Markdown。适配器默认提供预构建 HTML，并根据请求的偏好读取同一版本的 Markdown。Markdown 响应包含 `Content-Location`，并绕过共享缓存。页面响应按 `Accept` 区分，两个格式都沿用 HTML 页面的规范 URL。Vercel 的普通 HTML 请求直接走静态产物。Cloudflare Worker 通过平台的静态资源绑定交付文件。

```sh
docs deploy cloudflare --hybrid
docs deploy verify cloudflare --hybrid
```

这些部署目标只包含已校验的公开发布物。受保护的页面、私有资源与服务端鉴权使用 Node 部署。

## 发布面向 Agent 的接口 [#publish-an-agent-interface]

在 `docs.config.ts` 中设置 `site.agent: true` 并构建站点。发布物包括 `agent.json` 发现文档、OpenAPI 描述，以及按站点章节生成的 `llms.txt` 索引。主索引会链接到这些索引。可通过 `public/agent-instructions.md` 或 `public/api-versioning.md` 提供项目说明。可选 Skill 放在 `public/.well-known/agent-skills/<name>/SKILL.md` 并在前置元数据中填写描述，生成的技能索引包含 URL 和 SHA-256 摘要。如需在发现文档中补充产品信息，可在 `public/agent-profile.json` 中设置 `description` 或 `cli`。

使用 `docs deploy vercel --hybrid`、`docs deploy cloudflare --hybrid` 或 Node Site 服务启用 HTTP 行为。首页和公开页面可通过内容协商返回 Markdown，`/index.md` 和 `/guide/topic.md` 可直接读取对应的 Markdown。缺失的 Markdown 页面返回 404 并指向主索引。在首页使用 `?mode=agent` 可获取发现文档。站点挂载在子路径时，请为这些路径加上站点前缀。

该选项会保留 `/api` 和 `/api/v1/`。使用 `GET /api/v1/docs` 列出公开文档路由，可用 `locale` 筛选。使用 `GET /api/v1/docs/page?path=/guide/topic/` 读取单个页面的 Markdown。两个端点都返回活动构建版本。错误响应采用 `application/problem+json`，API 读取发布物的公开部分。浏览器请求继续使用默认 HTML 体验和已有访问策略。

## 在请求时渲染站点 [#serve-the-site-at-request-time]

当路由由 Docs SDK 接管，且你部署的是 Node 进程时，使用 Site 服务。先确认项目中的 `docs --help` 列出了构建选项 `--ssr` 和 `start` 命令。

在安装了 CLI 且包含页面的文档项目内，构建服务端发布物并启动它：

```sh
docs build --ssr
docs start --host 127.0.0.1 --port 4173
```

在另一个终端请求一条真实路由。例如，项目中有恢复指南时可运行 `curl -fsS http://127.0.0.1:4173/guide/recovery/`。HTML 响应中应包含标题和正文。再用浏览器打开地址，检查链接、资源和搜索。

服务也会响应 Agent 的 Markdown 请求。如果请求的 `Accept` 头中 `text/markdown` 的优先级不低于 HTML，同一路由会返回已发布的 Markdown，`Content-Location` 会指向对应的 Markdown 文件。浏览器仍会收到 HTML。所有页面响应都按 `Accept` 区分，以便缓存分别保存两种格式。可运行 `curl -fsS -H "Accept: text/markdown" http://127.0.0.1:4173/guide/recovery/` 试用。`docs dev` 的响应方式相同。静态托管无法按请求头选择格式，Agent 可直接读取 `/content/<route>index.md` 或 `llms.txt`。受[访问控制](/zh-CN/site/access/)保护的页面继续遵循原有响应规则。

构建容器镜像时运行 `docs build --ssr`，再运行 `docs deploy node`。将返回的 `directory`、匹配的 CLI 和 Site 包以及项目运行时依赖一同打入镜像。在 Node.js 22.12 或更高版本上用 `docs start --root <directory> --host 0.0.0.0` 启动。通过 `PORT` 或 `--port` 设置端口。请将服务端目录保存在私有存储中。如果 CDN 单独交付公开 HTML，将受保护内容的请求转发给 Site 服务。

需要在已有应用中渲染文档时，使用它的 [Framework SSR 路由](/zh-CN/framework/rendering/#render-a-guide-on-the-server)。应用可以共用同一份访问定义和会话存储。

接管 HTTP 监听的 Node 宿主可以使用 `@docs-sdk-dev/site/server` 的 `openSiteFetchHandler(root)`。每个部署修订版打开一次处理器，再把宿主的 Web `Request` 交给它。保留返回的 `Response` 状态、响应头和正文流。处理器从部署根目录读取发布物清单和对应的私有 SSR 包。

如果还在决定采用哪种部署方式，可以先看[发布方式指南](/zh-CN/site/deployment-guides/)。

## 验证页面加载性能 [#verify-page-load-performance]

使用相同的浏览器和限速设置，测试已部署的版本和对应的本地生产构建。多次执行冷缓存和热缓存导航，比较中位数和波动范围。在 Network 面板中对比阻塞样式表、字体、入口模块和最长的资源依赖链。分别测试普通 Markdown 页面，以及使用原生 View 或 Island 的页面。

禁用 JavaScript 后，仍可阅读 Site 的文章正文并使用基本链接。页面样式取决于编译后的文档及其原生 View。打开对应公开路由的开发 Inspector，可以查看页面加载各样式表的原因、采用的客户端入口，以及发布清单记录的资源大小。Inspector 也会列出每个 Island 的静态依赖。排查搜索性能时，从搜索控件首次可用开始测量，并在网络限速下确认最初输入的字符得以保留。对受保护路由，分别验证有会话和无会话的响应，确保私有页面和资源绕过共享缓存。

Docs Site 会为整份已编译发布物里实际使用的功能构建浏览器模块，覆盖非默认版本和语言。混合框架站点的普通 Markdown 页面先加载阅读界面；当页面需要 Island 时，才按其加载策略请求对应框架。搜索对话框下载期间即可输入，字典和匹配的索引数据按查询加载。

网络空闲后继续观察 Network 面板，再点击站内链接并打开目标页面的 Island。检查每一步的请求，包括入口模块再导入的依赖。发布目录可能包含其他页面所需的适配器，当前页面只会请求自己需要的资源。
