# 发布 OpenAPI 参考文档

本指南使用本手册随附的备份 API 契约。规范只包含一个列出备份记录的公开操作。[生成的操作参考](../reference/backup-api/list-backups.md)使用与下面示例相同的规范文件构建。

```ts title="content/pages/reference/backup-api.extension.ts"
import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default apiReferencePreset("content/pages/reference/backup.openapi.json", {
  scope: "reference/backup-api",
})
```

每个操作 ID 都是生成文档和语义实体的依据。为操作显式命名，可以在路径或标签变更后继续使用原引用。引用可以直接采用操作 ID 作为稳定目标。

[GET /backups](../reference/backup-api/list-backups.md)

## 检查生成结果

运行 `docs build`，打开操作页并核对响应 schema。再读生成的 Markdown，确认离开浏览器也能理解端点、参数和响应。使用 `docs context "maximum number of backups"` 可以从本地构建中查看检索证据。

当集合需要自定义选择或组合方式时，可分别使用 `openapi(spec)` 和 `apiTemplate()`，常见场景直接使用扩展即可。[交互式 API 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/api-client)可以向本地服务实际发送请求。本页的操作参考只描述已发布的契约。
