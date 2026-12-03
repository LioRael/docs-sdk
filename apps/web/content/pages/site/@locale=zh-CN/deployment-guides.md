---
translatedFrom: "a820eff0ea6d8235da6aae17d7656e8a4dec2672002faa3ce2b6c94ca4d2bc9f"
description: "为开源手册、API 文档、多语言文档或私有手册选择发布方式。"
---

# 选择发布方式

## 开源手册

先构建[静态站点](/zh-CN/site/deploy/#publish-static-files)。为公开指南设置稳定的文档标识和清楚的标题。随 HTML 一起发布 Markdown 和站点地图。若某个主要版本需要不同的说明，可添加[版本维度](/zh-CN/site/editions/)，并保留原有公开 URL 或设置重定向。部署前检查升级指南，并验证至少一条直接定位到命令的链接。

## API 手册

将 OpenAPI 文档纳入项目输入，根据其中的操作生成 API 参考。单独编写身份验证和首次请求指南，并在指南中引用稳定的操作 ID。需要展示 API 请求时，可将[交互式 API 参考示例](https://github.com/LioRael/docs-sdk/tree/main/examples/api-client)接到受控的端点上。示例应使用可丢弃的数据和经过服务端验证的凭据。生成配置见[生成参考文档](/zh-CN/framework/generation/)。

## 多语言手册

先在 `@locale=…` 目录下编写同一篇指南的两个语言版本。让它们共享文档标识，链接到各自实际发布的地址。添加译文检查，让原文修改后能提醒维护者复核。验证导航和搜索是否进入请求的语言版本，以及规范元数据是否对应读者当前访问的路由。

## 私有手册

使用[请求时渲染的站点服务](/zh-CN/site/deploy/#serve-the-site-at-request-time)，并将应用的会话解析器接入[文档访问控制](/zh-CN/site/access/)。将服务端发布物保存在受保护的部署存储中。用有权限和匿名两种会话访问同一文档，分别核对 HTML、Markdown、搜索和 Agent 查询。站点地图和公开索引应只暴露公开路由。
