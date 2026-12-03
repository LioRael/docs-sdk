---
translatedFrom: "a28f8eab8dde66ccbe89892435f3b17ee3b37608fd09c0b7fdd633b24d050d3a"
description: "通过本地构建，核验读者实际能看到的结果。"
---

# 发布前验证文档改动

先运行项目声明的检查。对于用脚手架创建的站点，检查文档源文件并构建发布物。

```sh
npm run check
npm run build
```

如果改动涉及 Site SSR，用已安装的 CLI 运行 `docs build --ssr` 和 `docs start`。请求一条实际路由，确认返回的 HTML 中有相应的标题和正文。参阅[服务端部署](/zh-CN/site/deploy/#serve-the-site-at-request-time)。

在预览中打开生成的页面，验证链接能进入该页面，并检查改动涉及的标题链接。如果 Agent 也会读取结果，请检查 Markdown 产物。若改动涉及共享模板，再核对另一篇使用该模板的页面。

使用当前 CLI 时，可运行 `docs check --changed`，基于本地发布物检查受影响的文档。构建后用 `docs audit --site` 审计已发布的链接、重定向和元数据。如果项目有检索用例，运行 `docs eval`，检查读者的问题是否仍能找到预期章节。

构建错误应指明文件、章节或诊断代码。用项目自己的命令复现，修正它指出的源文件后再次运行。报告实际检查过的页面、观察到的结果，以及未能运行的检查。

## 复核共享模板改动 [#review-a-shared-template-change]

重排章节时，在 `docs plan` 的 JSON 请求中传入 `artifactDiff: true`，比较原发布物和候选产物。用 `docs plan-artifacts <planId>` 检查变更的路径、字节数和摘要。按返回的偏移值查看完整结果。对比随方案保存，其他作者随后修改项目时，复核者仍能检查原方案。应用已复核的方案后重新构建，再提供改动后的页面。
