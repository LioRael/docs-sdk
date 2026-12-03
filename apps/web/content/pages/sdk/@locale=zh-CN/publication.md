---
translatedFrom: "9e4f05ab1ed0e4c7bee290de58a46a1a94674c998289b292d7483e7ed0bafd78"
description: "导出可移植发布物，声明公开文档，并从实际使用方解析。"
---

# 将文档发布为依赖

软件包可以随附文档接口。在 `content/documentation.module.ts` 声明具名导出，内部文件即使移动，消费者仍可通过受支持的入口引用它。

```ts
import { defineModule, doc } from "@docs-sdk-dev/core/authoring"

export default defineModule({
  exports: { installation: doc("cli/install") },
})
```

在生产端运行 `docs module publish`，保留返回的修订版。包中的文档声明应对应实际分发的软件版本和产物。从单独安装的使用方验证。直接读取工作区，可能掩盖 npm tarball 中缺失的文件。

## 选择交付目标 [#select-delivery-targets]

要构建可移植发布物，在 `docs.config.ts` 中选择 Markdown 和语义输出。

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/cli/config"

export default defineConfig({
  publication: definePublication({
    targets: [publish.markdown(), publish.semantic()],
  }),
})
```

添加 `publish.search()` 即可提供可搜索的可移植发布物。产物清单、文档清单、依赖记录和契约结果会随内容交付。完整 Site 构建还会生成 HTML 和 Web 资源。

## 解析软件包导出 [#resolve-a-package-export]

在使用方运行 `docs context --package <name> --export installation`。应从实际导入这个包的目录解析，尤其是存在多个版本的 monorepo。缺少文档、软件版本冲突和导出未知是不同的结果。多包接入时，[Linker](/zh-CN/reference/api/linker/)可解析公开承诺，并在升级前对比生成的锁定记录。

## 核对产物清单 [#inspect-the-artifact-inventory]

构建结果会返回产物清单的修订版。产物清单记录路径和摘要，文档清单记录文档版本、语义分片、投影目标和搜索数据。迁移时应复制整个修订版。同一份文档清单只能验证与它匹配的产物路径。

| 目标       | 需要验证的输出                                      |
| ---------- | --------------------------------------------------- |
| `web`      | HTML 路由、重定向页面和渲染资源，同时启用搜索目标。 |
| `markdown` | 可移植页面和章节文本，包括受支持的交互内容投影。    |
| `semantic` | 上下文变体、实体、关系和源证据。                    |
| `search`   | 已索引章节和发布的查询数据。                        |

即使选择自定义目标，也会包含 Markdown 和语义输出。其他交付格式可用 `publish.custom({ id, version, requires, deliver })` 加入带版本的适配器。宿主提供清单以及读取指定文档或章节 Markdown 的能力。适配器输出写在 `delivery/<id>/` 下。保持结果可复现，并只使用目标读者获准读取的发布视图。

## 选择模块分发方式 [#select-a-module-distribution]

`embedded` 将不可变的文档目录收进软件包。 `sidecar` 用使用方显式安装的独立包分发同一修订版。 `remote` 在指定基准 URL 下按修订版提供不可变的目录。三种方式都应在软件包的 `docsSdk` 声明中记录该版本的产物清单摘要。

打包后，从装有对应软件版本的使用方解析已导出的指南。验证产物缺失时能检查出失败，缺失公开名称时也会返回不同的结果。如何跨多个已安装版本核对，参阅 [Linker](/zh-CN/sdk/linker/)。
