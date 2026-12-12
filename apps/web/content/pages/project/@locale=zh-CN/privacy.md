---
route: "/privacy/"
description: "了解 Docs SDK 官方文档站如何处理阅读偏好及访问请求。"
---

# docs-sdk.dev 隐私说明

阅读公开手册和使用只读文档 API 均无需创建账户或提供 API 密钥。站点使用浏览器存储保存语言、框架和包管理器等偏好。若要删除这些偏好，可以在浏览器中清除本站数据。

本站由 Vercel 托管。Vercel 会处理请求以交付网站，详见其[隐私声明](https://vercel.com/legal/privacy-notice)。公开的问题跟踪系统由 GitHub 托管。提交报告前请查看[联系页面](/zh-CN/contact/)并移除不希望公开的信息。

文档 API 在服务实例的内存中短暂保留按 IP 计算的请求次数，用于限流；应用不会将计数写入持久化存储。
