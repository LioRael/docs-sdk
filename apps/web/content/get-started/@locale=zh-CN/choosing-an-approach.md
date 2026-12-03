---
translatedFrom: "0e753ccec550de199ff2c59b9d06b3ef4b4fc21ce5a846824b888b032f148c12"
description: "根据路由、渲染和发布由谁负责，选择合适的方式。"
---

# 选择接入方式

**我需要一个文档网站。** 从 [Docs Site](/zh-CN/get-started/installation/) 开始。你编写文档页面，站点负责生成导航和搜索。然后选择[静态托管或内置 SSR 服务器](/zh-CN/site/deploy/)。

**我的应用已经管理 URL 和布局。** 用 [Docs Framework 的渲染接口](/zh-CN/framework/rendering/)把发布后的内容接入现有应用。保留原有的路由、身份认证边界和应用外壳，在需要交互的区域加入交互岛。

**我希望命令行工具、编辑器或服务能回答文档问题。** 从 [Reader](/zh-CN/sdk/reader/) 开始，提供一份发布物和读取文件的方法。只消费已有文档的宿主可以省去站点渲染器和编写工具。

这三层可以一起用。例如，用 Site 发布手册，再让编辑器扩展读取同一次发布的内容。先用足以让第一个用例跑起来的那一层。
