# 资源行为

## createPlaygroundStore

从 `@docs-sdk-dev/web/playground` 导入。提供 getter 返回示例的源码、导出和控件声明。`values()` 读取当前状态，`serverSnapshot()` 捕获初始值，`set(name, value)` 按控件声明校验值，`reset()` 重新读取默认值。未知控件、非有限数值和未列出的选项会被拒绝。订阅状态变化，并在卸载示例时清理监听器。Solid 的 `createPlaygroundBehavior` 和 React 的 `usePlaygroundBehavior` 提供相应适配。

Edit the link label or switch its destination between Hosts and Components.

## createApiRequestBehavior

从 `@docs-sdk-dev/web/api-request` 导入。传入已发布的端点描述及 `{ fetch, signal?, onInvalid? }`。用 `set(key)(value)` 更新字段，通过 `parameterKey` 或 `credentialKey` 获取稳定字段名。`buildRequest` 构建 URL、请求头和正文，编码路径值，省略空的可选值，校验 JSON，并在 GET 或 HEAD 中省略正文。必填表单控件仍需宿主进行字段校验。HTTP 错误码会保留为可阅读的响应，传输失败时会显示配置的请求失败文案。

`snapshot()` 返回字段值、等待状态、状态文本、已有结果和正文错误。新请求会取消旧请求，被取消的请求也无法覆盖较新的结果。宿主信号或显式的 `dispose()` 会终止当前请求。传给 `fetch` 的选项会省略浏览器凭据并禁用缓存。宿主需要授权端点和所提供的请求头，并把凭据值留在本地表单状态中。

The form reads GET /manifest.json and reports the HTTP status and response text.

## resourcePreviewPlan

从 `@docs-sdk-dev/web/resource-preview` 导入。它将受信任的已编译预览路径与资源的运行时及发布元数据配对。用 `resourcePreviewCandidates` 随文档变化列出可用的预览方案，用 `resourceIsland` 获取预览所需的完整 JS/CSS 依赖。宿主提供自己的资源 URL 和预览控件时，可以使用这些帮助函数。

## mountContentIslands

自定义宿主从 `@docs-sdk-dev/web/islands` 导入。传入有作用域的界面区域、受信任的已注册加载器和取消信号。策略覆盖可见、空闲、立即、交互和显式激活。打开预览时会调用注册的加载器，传入声明的属性、上下文访问权限和生命周期。兼容的服务端预览用对应适配器挂载，不兼容或失败时保留可移植的后备内容。

`defineIslandAdapter` 和 `createIslandLoader` 将每个框架的模块接入通用挂载契约和清理函数。`activateContentIsland` 请求激活指定容器。当父文档切换上下文或路由时，应隔离生命周期，避免过期加载器挂载到下一个实例。

## createIslandPreloader

从 `@docs-sdk-dev/web/islands` 导入。传入文档、生命周期信号，以及可选的预算和 `onEvent`。对已声明资源调用 `watch(wrapper, resource, policy, activation)`，或通过 `preload(resource, reason)` 显式说明预加载原因。浏览器队列按修订版去重文件，限制并发、字节数和请求数，并在受限网络上停止推测性加载。匹配的用户意图可以在激活前预热所需资源。

`selectIslandPreloads` 在生产端选择服务端资源提示，`createIslandPreloader` 调度可选的浏览器提示。跳过或未能发出提示时，常规激活路径仍可使用。请提供浏览器最终使用的资源 URL 和按顺序排列的完整静态依赖。

参阅[资源调度和激活策略](../rendering.md#schedule-island-resources)。

## createPlaygroundBehavior

在 Solid 响应式作用域内从 `@docs-sdk-dev/solid/content/playground` 导入。它按声明的控件提供响应式的 `values`、`set` 和 `reset`。从 React 的内容入口导入同名的 `createPlaygroundBehavior` 会得到 Web Foundation store 的构造函数。

## usePlaygroundBehavior

从 `@docs-sdk-dev/react/content/client` 导入。传入规范化的控件元数据，得到响应式的属性值以及经校验的 `set` 和 `reset` 操作。更换控件对象会创建另一个 store，因此预览保持挂载时应复用同一个声明。

## useApiRequestBehavior

从 `@docs-sdk-dev/react/content/client` 导入。传入端点元数据和稳定的传输配置。Hook 返回 `{ request, state }`，订阅共享请求行为，并在该行为离开 React 组件树时清理。
