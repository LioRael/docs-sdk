# @docs-sdk-dev/web/page-actions

## 导出 [#exports]

从 `@docs-sdk-dev/web/page-actions` 导入。完整签名见已安装入口的 TypeScript 声明。

### PageAction

### PageActionTarget

复制页面发布的 Markdown 或在 AI 助手中打开。与框架无关，Site 和各原生宿主可用自己的标记提供这些操作。

### copyPageMarkdown

在点击带来的用户激活期内将页面 Markdown 写入剪贴板。接受待决 ClipboardItem 的浏览器（Safari 需要）会收到表示获取结果的 Promise，其余浏览器先获取文本再写入。

### pageActionTargets

### pageActions

页面提供的操作。没有公开 Markdown 的页面（例如带访问控制）不显示操作。助手链接需要 Markdown 的绝对 URL，只有配置了 `site.url` 的站点能提供，助手会从该地址获取内容。
