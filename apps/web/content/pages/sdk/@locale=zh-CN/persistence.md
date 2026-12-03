---
translatedFrom: "5d9896909df5fd5d90ef5ca5e47d39ec45c723179bcbaecede568d85be2b9a38"
description: "记住阅读选择，按语义范围隔离，并接入自定义偏好存储。"
---

# 持久化上下文与维度选择

上下文键或维度声明 `persistence` 后，可以记住选择。需要在浏览器中长期保留时，添加 `persistence: "local"`。临时的预览状态可省略该设置，留在内存中。

```ts title="content/contexts/runtime.context.ts"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const runtime = defineContextKey({
  id: "runtime",
  values: ["node", "bun"],
  default: "node",
  writable: true,
  persistence: { adapter: "local", sync: true },
})

export default defineContext({
  keys: [runtime],
  dimensions: [runtime],
  grants: { Tabs: { read: [runtime.id], write: [runtime.id] } },
})
```

同一选择也要决定发布的资源变体时，将该键加入 `dimensions`。使用绑定的控件共用一个偏好。不相关的键无需加入列表。需要完整文档分别拥有路由及回退策略时，使用[文档版本](/zh-CN/site/editions/)。

| 适配器    | 生命周期                                                                 |
| --------- | ------------------------------------------------------------------------ |
| `memory`  | 当前持久化运行时。                                                       |
| `local`   | 同源标签页共用的浏览器存储。设置 `sync: true` 可跟踪其他已打开的标签页。 |
| `session` | 限定在标签页浏览会话里的会话存储。                                       |
| `cookie`  | 浏览器 Cookie。配置了 Cookie 恢复的请求时宿主可读取。                    |
| 自定义 ID | 为宿主或当前账户注册的适配器。                                           |

在 [Package Install 页面](/zh-CN/framework/components/code/package-install/)可以试用共享偏好。选择包管理器，再打开不带参数的页面 URL，浏览器会恢复该选择。带 `?pm=bun` 的 URL 只会为本次访问选择 Bun。只有显式选择才会保存偏好。在本站可通过 Docs 品牌链接恢复记住的产品和语言。直达链接仍按地址打开相应版本，只有在产品或语言菜单中选择才会改写这些偏好。

## 选择稳定的作用域 [#choose-a-stable-scope]

| 键作用域   | 存储所属对象                                             |
| ---------- | -------------------------------------------------------- |
| `project`  | 由 `site.persistenceId` 或包名标识的项目。默认使用此项。 |
| `scope`    | 声明的语义作用域。                                       |
| `document` | 逻辑文档的作用域和 ID，由该文档的各个版本共享。          |
| `section`  | 逻辑文档中显式指定的章节标识。                           |
| `example`  | 文档或章节中显式指定的示例标识。                         |

定制宿主应向 `createContextStore` 或子作用域提供对应的标识。在同源下的不同部署如果共用包名，使用不同的 `site.persistenceId`。独立产品共用项目 ID 时传入 `namespace`，需按已认证账户隔离偏好时传入 `account`。从已认证宿主取得稳定且不透明的账户标识。账户变更时清理运行时并创建新的实例。临时覆盖和锁定值留在各自范围内。缺少必需标识时，store 仍可在内存中工作。

## 解析选择与重置 [#resolve-a-choice-and-reset-it]

有效的用户请求依次来自显式 URL、当前选择、已记住的偏好和声明的默认值。宿主锁定优先级更高。请求的文档版本不可用时，解析可能返回其他版本。记录会保留用户本来的选择，回退不会覆盖它。共享链接只在本次访问优先。重置会清除记录，再由剩余请求或默认值决定结果。

`ContextScope.resolution()` 报告请求值、解析值和持久化值。对于文档版本，检查维度决策，了解请求值、解析值、回退原因和目标。URL 和持久化应单独配置。提供文档、资源或账户数据前，要根据宿主访问规则重新验证权限。

## 注册适配器 [#register-an-adapter]

适配器读取和写入序列化记录。适配器可以返回 Promise，`get`、`set`、派生计算和订阅仍保持同步。运行时根据键定义检查恢复值，新选择发生后会忽略迟到的恢复结果，并按顺序执行写入和重置。如果存储支持取消，异步操作应遵循传入的信号。通过运行时的 `onError` 回调处理失败。

```ts title="preferences.ts"
import { definePersistenceAdapter } from "@docs-sdk-dev/core/context"

type AccountPreferences = {
  get(key: string, options: { signal: AbortSignal }): Promise<string | undefined>
  set(key: string, record: string, options: { signal: AbortSignal }): Promise<void>
  delete(key: string, options: { signal: AbortSignal }): Promise<void>
}

export function accountAdapter(preferences: AccountPreferences) {
  return definePersistenceAdapter({
    id: "account",
    read: (key, { signal }) => preferences.get(key, { signal }),
    write: (key, record, { signal }) => preferences.set(key, record, { signal }),
    remove: (key, { signal }) => preferences.delete(key, { signal }),
  })
}
```

向 `createPersistenceRuntime` 或 `createBrowserPersistence` 传入 `adapters`。扩展可以提供 `persistenceAdapters` 和 `persistenceMigrations`，自定义宿主可从 `createRegistry().persistence` 取出使用。Site 可通过已发现的 `.extension.ts` 提供 `persistenceModules`。项目相对路径（以 `./` 开头）或已安装包入口应默认导出一个对象，含 `adapters` 和可选的 `migrations`。React 或 Next.js 可从客户端入口使用 `PersistenceProvider` 来提供兼容浏览器的适配器。Next 请求渲染通过 `createDocs({ persistenceForRequest })` 提供服务端适配器。凭据和账户存储留在受信任宿主后面。[IndexedDB 示例](https://github.com/LioRael/docs-sdk/blob/main/tests/fixtures/playground-persistence/site/reading-persistence.ts)展示了无需服务依赖的浏览器适配器。

## 演进已保存的值 [#evolve-stored-values]

变更偏好的含义或可接受的表示时，提高 `version`。发布契约中将 `migrate` 设为已注册函数的名称。独立 Context store 可接受回调。回调可以返回替换值，也可以返回 `undefined` 丢弃旧偏好。运行时会检查替换值后再保存。用毫秒设置 `expiration` 可以限制有效期。记录缺失、过期、无效或不可读取时，会回退到合适的值。

组装自定义浏览器运行时时，可用 `legacyBasePath` 指定现有 Site 维度记录的旧挂载路径。早期的 Context 记录使用同源全局的键，没有项目标识。只有能确认这些记录属于当前项目时，才为 Site 设置 `site.migrateLegacyContext: true`，或在自定义浏览器运行时设置 `migrateLegacyContext: true`。运行时会复用有效的旧值，并在写入成功后移除旧记录。已有的无头 `ContextStorage` 适配器仍可使用。

## 渲染与水合 [#render-and-hydrate]

静态渲染和公开 ISR 使用发布的默认值，以及 URL 或版本上下文。首次渲染后再接入浏览器运行时以恢复本地偏好。个性化 SSR 应用请求 Cookie 或账户适配器为当前请求创建独立快照，并使用同样的值进行渲染和水合。HTML 包含特定请求的偏好时，以私有、不可缓存的响应交付。规范 URL 继续对应文档标识。共享 CDN 或 ISR 输出应在浏览器端恢复个人偏好。

对 Next.js 路由，共享的 SSG 或 ISR 使用 `getPage`，请求时路由使用 `getPageForRequest`。后者读取请求专属的快照并退出 Next 的预渲染。独立 React 宿主可用 `createPageContextPresenter` 将快照附到传给 `DocsPage` 的页面。自定义宿主可以调用 `createRequestContextSnapshot`，并在 `createBrowserContextBridge` 中延迟激活。内置 Site 服务器提供请求时渲染产物时，会为使用 Cookie 的键处理这一步。

参阅 [Context API](/zh-CN/reference/api/core-context/)、[上下文桥接 API](/zh-CN/reference/api/web-context-bridge/)及 [Web 适配器 API](/zh-CN/reference/api/web-persistence/)。
