---
description: "使用已有会话、策略和租户权限保护文档站点。"
---

# 访问控制

要让文档仅登录可见，请在服务端逐次校验会话，并确保私有内容不会进入静态文件、公开搜索和共享缓存。在 `docs.config.ts` 中添加一份服务端访问定义，然后在内容中引用其中的策略名称。由你的应用提供会话和权限数据。公开的 Markdown 站点无需配置访问规则。

## 接入会话

在仅供服务端使用的模块中定义策略。宿主负责根据请求解析已认证的会话，并读取其当前权限。下面的声明展示了配置需要的宿主函数。实际项目中请导入自己的实现。也可以将访问定义拆到单独的 `docs.access.ts` 文件，在嵌入应用的路由中复用。

```ts
// docs.config.ts
import { defineAccess } from "@docs-sdk-dev/core/access"
import { defineConfig } from "@docs-sdk-dev/site/config"

type HostSession = {
  displayName: string
  permissions: readonly string[]
  organizations: readonly string[]
}

declare function getSession(request: Request): Promise<HostSession | null>
declare function handleAuthRequest(request: Request): Promise<Response | undefined>

export const access = defineAccess({
  async context(request) {
    return { session: await getSession(request) }
  },
  policies: {
    member: ({ session }) => session != null,
    pro: ({ session }) => session?.permissions.includes("docs:pro") === true,
    internal: ({ session }) => session?.permissions.includes("docs:internal") === true,
    tenant: ({ session }, resource) =>
      "identity" in resource && session?.organizations.includes(resource.identity.scope) === true,
  },
  account: ({ session }) => (session ? { name: session.displayName } : undefined),
  handle: handleAuthRequest,
})

export default defineConfig({
  access,
  site: {
    auth: { login: "/login", logout: "/logout", routes: ["/auth/callback"] },
    // For a whole-site gate, add access: access.rule("member").
  },
  assetAccess: {
    "/protected-assets/deployment-guide.pdf": access.rule("pro"),
  },
})
```

解析器接收 Web `Request`。策略可以异步查询权限，也可以检查编译后的资源标识。使用宿主会话确定身份、角色、订阅和租户成员关系。URL 参数、阅读偏好和 Docs SDK 的维度可以选择文档版本，成员身份由宿主会话决定。

认证端点使用以根目录为基准且不含查询字符串的路径。Site 会在检查文档权限前，将这些路径交给 `handle` 处理。自定义宿主也可以指向自己的处理器。在身份提供方中配置该宿主允许的回调地址。实现处理器时，确认请求中的返回地址属于站内，并应用宿主的 Cookie 和 CSRF 规则。Site 主题使用 POST 提交退出登录操作。

如果主题需要区分「已登录但无权访问」和「需要登录」，请提供 `account`，只返回允许读者看到的显示字段。

## 为内容分配策略

Markdown、MDX、JSON 和 TypeScript 使用同一套访问规则。文档级规则适用于它的所有版本。要单独限制某个版本，使用 `editionAccess`。

```yaml
---
title: Deployment guide
access:
  all: [member]
  any: [pro, internal]
---
```

规则中的 `all` 要求通过列出的每一项策略，`any` 要求至少通过一项。两组同时存在时都要通过。站点、发布物、集合、文档和版本的要求逐层叠加，子项必须满足继承的要求。在 TypeScript 中，`access.rule(...)` 会根据访问定义补全并校验策略名称。

在集合上设置 `access`，可以保护其中的条目。文档可以通过 `sectionAccess` 按语义章节 ID 设置规则，模板也可以直接在章节上设置 `access`。普通 Markdown 和 MDX 的语义章节是 `body`。需要保护更小的内容块时，使用顶层的 `restricted` 指令：

```md
# Deployment

Every reader sees this introduction.

:::restricted{access="pro"}

## Recovery keys

Paid members can read these instructions.
:::
```

MDX 的 `When` 分支也可以包含受限区块。例如，在现场检查分支内用 `:::restricted{access="member"}` 保护校准步骤。正文、目录、Markdown 和 Agent 输出共用选定的分支及会话权限。条件章节或区块的策略可从 `resource.context` 读取实际采用的阅读选项。权限仍由宿主会话判定。

结构化 JSON 和 TypeScript 内容可在顶层块上设置 `access`。读取受保护的内嵌内容时，读者还需要有权访问被引用的内容，包括其中被复制的受保护内容块。含有链接或嵌入了受限依赖的投影，可能会整体隐藏。请将可独立访问的简介放在单独的块或章节里。

将受保护的本地文件放在 `protected-assets/`，并在 `assetAccess` 注册部署后以站点根目录为基准的 URL。链接资源也可以继承调用它的读取端的限制。项目的 `public/` 目录遵循宿主自己的部署规则。Next.js 会直接提供该目录，因此 Docs SDK 的 Web 构建器拒绝将受限文件放在那里。

## 构建和部署

```sh
docs build --ssr
docs start
```

将 `dist/site` 的内容发布到公开源站，配套的 `dist/server/<buildRevision>/` 则放在同一部署的服务端专用存储中。将受保护路径和受保护 API 的请求转发给 Site 服务。对混合公开与受限内容的页面，如果需要按授权提供完整正文，也应转发给 Site 服务。静态托管仍可提供它们的公开投影。受限项目使用纯静态构建时会报 `DOCS_ACCESS_DELIVERY`。

Site 根据公开视图生成公开导航、目录、Markdown、搜索和语义产物。请求时渲染的 HTML 和内容端点使用根据当前会话构建的视图。受保护的响应使用 `Cache-Control: private, no-store`，并按 Cookie 和 Authorization 区分。代理应保留这些响应头，让受保护路由绕过共享缓存，并严格限制对服务端目录的访问。

受保护的 HTTP 端点位于 `/api/docs/` 下。调用 `manifest`、`search?q=…`、`semantic?id=…`、`markdown?route=…`、`agent?route=…`、`llms.txt`、`llms-full.txt` 或通过 POST 调用 `mcp` 时，使用调用方平常使用的 Cookie 或 Bearer Token。HTTP MCP 端点提供文档的 Context、Check 和可见资源。Check 评估调用方可见的发布视图。本地 CLI 检查使用开发者的文件系统权限分析工作项目。对受保护的项目运行 `docs dev` 时，请求仍需授权，浏览器中的编写和检查路由会停用。

要在应用里复用访问定义，参阅 [Framework 宿主](/zh-CN/framework/hosts/)。服务端发布物的目录结构见[部署站点](/zh-CN/site/deploy/)。
