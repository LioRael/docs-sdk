---
translatedFrom: "e4d866cf70df0f20d17ebb3fd090b54f9b42a21c466fe672840496420c707179"
description: "根据路由、渲染和发布由谁负责，选择合适的方式。"
---

# 选择接入方式

**我需要一个文档网站。** 从 [Docs Site](/zh-CN/get-started/installation/) 开始。你编写文档页面，站点负责生成导航和搜索。然后选择[静态托管或内置 SSR 服务器](/zh-CN/site/deploy/)。

**我的应用已经管理 URL 和布局。** 用 [Docs Framework 的渲染接口](/zh-CN/framework/rendering/)把发布后的内容接入现有应用。保留原有的路由、身份认证边界和应用外壳，在需要交互的区域加入交互岛。

**我希望命令行工具、编辑器或服务能回答文档问题。** 从 [Reader](/zh-CN/sdk/reader/) 开始，提供一份发布物和读取文件的方法。只消费已有文档的宿主可以省去站点渲染器和编写工具。

这三层可以一起用。例如，用 Site 发布手册，再让编辑器扩展读取同一次发布的内容。先用足以让第一个用例跑起来的那一层。

## 按项目需要逐步扩展

| 层级                  | 从这里开始                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **编写（Write）**     | 按[快速开始](/zh-CN/get-started/quick-start/)添加 Markdown。Site 会生成导航、搜索和 Markdown 版本。                                       |
| **定制（Customize）** | 用[外观](/zh-CN/site/appearance/)调整主题，用[导航](/zh-CN/site/navigation/)组织页面，用[版本与语言](/zh-CN/site/editions/)管理不同版本。 |
| **组合（Compose）**   | 用[内容来源](/zh-CN/sdk/sources/)接入结构化内容。从 [SDK 概念](/zh-CN/get-started/concepts/)了解模板、集合、视图和扩展。                  |
| **构建（Build）**     | 用 [Reader](/zh-CN/sdk/reader/)构建 CLI、编辑器集成或嵌入式帮助。需要发布或语义契约时查阅 [API 索引](/zh-CN/reference/api/)。             |

这四个层级描述了项目使用 SDK 的深度。简单指南可以一直停留在编写层级。项目也可以只为某个功能使用更高层级，其余页面仍用 Markdown。
