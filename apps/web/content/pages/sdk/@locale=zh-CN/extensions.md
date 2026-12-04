---
description: "选择扩展贡献，保持投影和导入边界，并验证带版本的安装。"
---

# 扩展编译器和发布物

扩展将相关能力打包在具有版本的 ID 下。可以从本地资源开始。如果多个项目需要安装并启用同一 schema、来源、模板、视图、投影或其他支持的能力，再提取成扩展。

```ts title="content/extensions/retention.extension.ts"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import template from "../templates/retention.template.js"

export default defineExtension({
  id: "operations/retention",
  version: "1.0.0",
  templates: [template],
})
```

```ts title="content/templates/retention.template.ts"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate<{ days: number }>({
  sections: {
    retention: { title: "Retention", content: ({ data }) => `Keep backups for ${data.days} days.` },
  },
})
```

完整资源包的本地使用、注册表启用和随包 Skill，见[扩展发布指南](/zh-CN/framework/extensions/)。已安装的依赖经配置启用后才会作为扩展执行。固定已复核的版本，使用注册表的预览和应用命令更新绑定。

## 保留每个目标的契约 [#preserve-each-targets-contract]

自定义内容类型应提供 schema，以及需要保留内容的各个目标的投影。消费者能实际加载的额外输出可以用 `defineProjectionTarget` 定义。将浏览器模块与生产端声明分开。Markdown 投影和稳定锚点使读者和 Agent 在交互代码加载前也能读取有用信息。

自定义来源适配器应从捕获的输入读取。提供方可以声明输出的种类及实体类型，便于编译器验证新产物和已缓存产物。计算资源时，通过 `defineDerivation` 声明派生，再借助 `resourceProvider` 接入。[资源生成](/zh-CN/sdk/resource-generation/)介绍了构建配置和示例证据。

## 追踪扩展来源 [#track-a-dependency-on-an-extension-source]

文档需要跟踪捕获的来源时，为每条相关记录提供稳定的实体 ID 和能反映修订的内容。生成的集合条目与手写页面使用相同的 `derivedFrom` 声明。引用已发布文档时使用文档标识。如果提供方输出的是事实，可以使用 `{ entity: "record:operations/retention", context: { product: "backup" } }`。验证消费者项目之前，先启用扩展并捕获其输入。

使用生成的派生关系调查变更或[复核依赖该来源的版本](/zh-CN/site/editions/)。出处说明输入来自何处。派生关系说明实体变化时需要审核哪些文档。

偏好存储可以注册[持久化适配器](/zh-CN/sdk/persistence/#register-an-adapter)。Site 会加载扩展声明的运行时模块。自定义宿主可以将注册表的持久化贡献交给自己的运行时。

## 验证升级 [#verify-an-upgrade]

打包扩展并从另一个项目安装。确认消费者能通过公开入口构建、找到投影，并在启用时发现扩展 Skill。升级到另一个版本，先检查复核结果再应用。还应测试禁用时的行为，尤其是引入新内容类型的资源。
