# API Request

## 交互预览

The form reads GET /manifest.json and reports the HTTP status and response text.

## 用法和源码

```ts
import { createApiRequestBehavior, type PanelProps } from "@docs-sdk-dev/solid/content/api-request"

export function endpointRequest(endpoint: PanelProps, allowedOrigin: string) {
  return createApiRequestBehavior(endpoint, {
    fetch: (input, init) => {
      if (new URL(String(input)).origin !== allowedOrigin) throw new Error("Endpoint unavailable")
      return fetch(input, init)
    },
  })
}
```

预览中的请求从官方站点的实际 URL 读取公开清单。表单按钮执行 `send()`，输出部件显示 HTTP 状态。

## 部件结构

Solid 通过 `ApiReference` 提供 `createApiRequestBehavior` 和低层请求部件。React 还从交互入口提供现成的 `ApiRequestPanel` 和 `useApiRequestBehavior`。

## 状态、样式和可访问性

快照公开 `values`、`pending`、`status`、`result` 和 `bodyError`。等待时禁用重复提交、为控件命名并宣布状态。传输前先报告 JSON 正文错误。新请求会取消上一个请求。

## 渲染与投影

凭据字段初始为空，并属于当前请求的状态。编写的 API 参考独立于实时面板发布端点详情。

## API 参考

[`@docs-sdk-dev/solid/content/api-request`](../../../reference/api/solid-content-api-request.md)

。[请求行为](../../behaviors/resources.md#createapirequestbehavior)。
