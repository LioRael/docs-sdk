---
route: "/developers/"
description: "使用 Docs SDK 文档 API 列出已发布页面并获取 Markdown，包含 OpenAPI、快速上手与错误响应说明。"
---

# Docs SDK 文档 API

通过公开 API 列出官方文档、选择语言版本并读取已发布的 Markdown。所有请求均为只读，无需 API 密钥。

```sh
curl -fsS https://docs-sdk.dev/api/v1/docs
curl -fsS --get https://docs-sdk.dev/api/v1/docs/page \
  --data-urlencode 'path=/zh-CN/get-started/introduction/'
```

目录包含各页面的标题、规范路由、版本维度及 Markdown 产物路径。单页响应返回相同的元数据与完整 Markdown。两个端点都返回 `buildRevision`，便于判断数据是否来自同一次部署。

无效路径、页面不存在或不支持的方法会收到 `application/problem+json` 响应。可从 `code` 读取稳定的错误标识，从 `resolution` 查看处理方式。使用 GET 读取内容，使用 HEAD 查看响应头。

Vercel 上的 API 按客户端 IP、服务实例限流：每 60 秒最多 120 次。响应中的 [IETF RateLimit 草案](https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-ratelimit-headers-12)结构化字段 `RateLimit-Policy` 和 `RateLimit` 分别表示限流策略和当前实例的可用额度。连续请求可能到达不同实例。收到 HTTP 429 时，按 `Retry-After` 指定的秒数等待后再试，不要立即重试。此限流不适用于 HTML、静态 Markdown 文件或其他托管适配器。

- [OpenAPI 契约](https://docs-sdk.dev/openapi.json)
- [API 目录](https://docs-sdk.dev/.well-known/api-catalog)
- [Docs SDK TypeScript API 参考](/zh-CN/reference/api/)
- [npm 上的 Docs SDK CLI](https://www.npmjs.com/package/@docs-sdk-dev/cli)
- [API 版本与弃用政策](/api-versioning.md)
- [Docs SDK MCP 服务](/zh-CN/mcp/)
- [Docs SDK CLI 参考](/zh-CN/reference/cli/)
