---
translatedFrom: "f31b86f9109efbc20bf3e647e33d372c70212e9f433680b332df2094bf78ce9e"
description: "让 Agent 在应用管理的路由中嵌入真实文章并验证原生运行时。"
---

# Docs Framework Agent 快速入门

在已经管理路由、布局和会话的应用中使用下面的提示词。

<ContextContent>
<When framework="solid">

```text
在现有 Solid 2 应用中用 Docs Framework 加入真实的帮助文章。读取已安装
的 docs-sdk Skill 和公开类型。用 @docs-sdk-dev/solid/document 的部件
与 DocsProvider 读取当前发布物。保留应用的路由、布局和会话。

构建宿主，并检查响应 HTML 包含文章正文和标题锚点。在浏览器中打开深层
链接，操作一个原生 Solid 控件。报告核对的软件包、路由和命令。
```

</When>
<When framework="react">

```text
在现有 React 应用中用 Docs Framework 加入真实的帮助文章。读取已安装
的 docs-sdk Skill 和公开类型。用 @docs-sdk-dev/react/server 的 DocsPage
或原生服务端部件渲染已编译发布物。交互控件使用适配器的客户端入口。

保留应用的路由、布局和会话。构建宿主，请求文章路由并确认响应包含正文
和标题锚点。在浏览器中验证深层链接和一个原生 React 控件。报告核对的软件
包、路由和命令。
```

</When>
<When framework="next">

```text
在这个 Next.js App Router 应用中加入一篇真实帮助文章。读取已安装的
docs-sdk Skill 和公开类型。用 @docs-sdk-dev/next/server 打开已编译的
发布物。在服务端组件中渲染文章，并用 generateStaticParams 枚举公开路由。
浏览器状态与事件处理器放在独立的客户端组件。

执行生产构建并启动 Next.js。请求文章地址，在浏览器中验证标题锚点和一个
客户端控件。若示例用到 Server Action，提交真实表单并检查响应。报告核对的
软件包、路由和命令。
```

</When>
</ContextContent>

按照[选择 Web 宿主](/zh-CN/framework/hosts/)确认服务端和客户端入口。从[组件参考](/zh-CN/framework/components/)选择能提供所需行为的最小公共接口。如果安装的版本缺少当前工作区所用的入口，请先查看[兼容性](/zh-CN/reference/compatibility/)，再选择其他导入路径。
