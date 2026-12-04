import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { apiTemplate, openapi } from "@docs-sdk-dev/openapi"

const scope = "reference/backup-api"
const spec = "content/specifications/backup.openapi.json"
const original = openapi(spec)
type ApiData = NonNullable<Awaited<ReturnType<typeof original.load>>["records"][number]["data"]>
const chinese = openapi("content/specifications/backup.zh-CN.openapi.json", {
  context: { locale: "zh-CN" },
  text: {
    "zh-CN": {
      name: "名称",
      in: "位置",
      type: "类型",
      required: "必填",
      description: "说明",
      field: "字段",
      status: "状态",
      body: "正文",
      yes: "是",
      no: "否",
      requiredBody: "必填",
      optionalBody: "可选",
      example: "示例",
      deprecated: "已弃用。",
      authentication: "身份验证",
      none: "无",
      and: "且",
      or: "或",
      scopes: "作用域",
      tryIt: "试运行",
      tryItNote: "请求从浏览器发送到 {server}。服务端必须通过 CORS 允许本站，浏览器才会提供响应。",
      tryItCredentials: "凭据只为当前页面保留，不会写入存储。",
      pathParameters: "路径参数",
      queryParameters: "查询参数",
      headerParameters: "请求头",
      credentials: "凭据",
      token: "Bearer 令牌",
      username: "用户名",
      password: "密码",
      showSecret: "显示",
      bodyLabel: "正文",
      send: "发送请求",
      sending: "正在发送…",
      response: "响应",
      responseHeaders: "响应头",
      responseBody: "响应正文",
      requestFailed: "请求失败。服务器可能无法访问，或其 CORS 策略未允许此站点。",
      invalidJson: "正文不是有效的 JSON。",
      emptyBody: "无正文。",
    },
  },
})

export default defineExtension({
  id: "presets/api-reference/" + scope,
  version: "1",
  collections: [
    defineCollection({
      id: scope,
      scope,
      source: spec,
      template: apiTemplate(),
      from: [
        defineSource<ApiData>({
          async load({ readSource, scope }) {
            return {
              records: (await readSource!(original, { scope })).records.map((entry) => ({
                ...entry,
                dimensions: { locale: "en" },
              })),
            }
          },
        }),
        defineSource<ApiData>({
          async load({ readSource, scope }) {
            return {
              records: (await readSource!(chinese, { scope })).records.map((entry) =>
                entry.data === undefined
                  ? entry
                  : {
                      ...entry,
                      sections: {
                        parameters: { title: "参数" },
                        request: { title: "请求正文" },
                        samples: { title: "代码示例" },
                        responses: { title: "响应" },
                      },
                    },
              ),
            }
          },
        }),
      ],
    }),
  ],
})
