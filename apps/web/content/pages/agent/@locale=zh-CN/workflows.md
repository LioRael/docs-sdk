---
translatedFrom: "4027b4a8ec88a3ee09f8d4e81ccfc58e6d809cf3974e1eed073c3ae511adb07e"
description: "为四种常见任务选择第一步及相应的验证方式。"
---

# 常见工作流程

**创建站点。** 在空目录中创建脚手架，安装声明的依赖，将一篇入门页替换成实际指南。根据读者使用的宿主选择交付方式。构建后用静态托管查看指南，或在已安装 CLI 支持时使用内置 Site SSR。参阅[安装指南](/zh-CN/get-started/installation/)。

**维护页面。** 找到编写源文件，或沿生成章节的出处找到其来源。编辑负责生成内容的文件，再检查受影响的文档。如果路由改变，构建并验证新页面。读者还需要旧地址时添加重定向。参阅[编写页面](/zh-CN/site/authoring/)。

**迁移手册。** 生成迁移计划，复核诊断，再与现有站点对比计划中的路由。切换流量前，明确处理不受支持的 MDX。参阅[迁移](/zh-CN/reference/migration/)。

**扩展发布物。** 首先确定使用方。自定义渲染可以沿用现有语义内容。项目需要新的来源或内容契约时，再引入来源或扩展。参阅[扩展指南](/zh-CN/framework/extensions/)。

## 复核内容改动 [#review-changes-to-content]

在文档项目中执行以下命令。终端可交互式确认一项已复核的写入。脚本则接收 JSON，并显式应用复核哈希。

```sh
docs new guide/install
docs explain /guide/install/
docs move guide/install get-started/install
docs rename context old-key new-key
docs fix content/guide/index.md
```

检查预览后，在原命令加上 `--apply <review>`。预览阶段不会编辑源文件，后续源文件变更会使复核失效。编译器能够确认时，移动会保留文档标识。现有公开路由需要继续可用时，才传 `--redirect`。重构涉及的文件仍与执行后的字节一致时，可以用 `docs rename undo <review>` 恢复。Fix 会为指向重定向的链接提供具体修改方案，保留查询参数，在目标页验证片段，并报告其他诊断供你从源文件复核。

可以生成编辑器用的项目声明。

```sh
docs typegen --project > docs-project.d.ts
```

项目声明直接根据源文件生成，无需发布。它列出文档和章节 ID、已注册的资源、上下文、维度、组件属性和语义实体。可在编辑器里用 `docs lsp` 提供诊断、补全、跳转和受支持的语义重命名。
