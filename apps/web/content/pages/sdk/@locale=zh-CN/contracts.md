---
translatedFrom: "2cf4560129d4eb2cea49023f3625b53fce9294bd01813d2291ddd9d2b296dbba"
description: "在发布前找出落后原文的译文、无效引用和受影响的消费者。"
---

# 检查契约与变更影响

在当前项目运行 `docs check` 检查语义契约。检查结果会列出触发的规则、实体，通常还有源位置。先修正它指出的源文件。例如，要修改生成的组件属性表，可能需要编辑库源码中的 JSDoc 注释。

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  contracts: { "prop-has-description": { severity: "error" } },
})
```

仅当某个实体确实有需要例外的理由且已记录时，才声明例外。过期的例外会被报告。未获豁免的契约错误会导致构建失败。

## 检查变更的影响 [#review-the-effect-of-a-change]

先发布一份基准，再编辑源文件并运行 `docs impact`。报告会比较语义变体，沿依赖关系找到受影响的页面。留意移除的路由、变化的事实及共享章节的使用方。有兼容的基准时，`docs check --changed` 可以只检查受影响范围。

使用 `docs trace <entity-id>` 查询单个事实背后的证据。`docs diagnostics --json` 提供带位置的诊断，方便工具处理。契约检查核对项目声明的规则。[检索问题](/zh-CN/site/search/)可验证读者是否能找到答案，[部署检查](/zh-CN/site/deploy/)可验证实际发布的字节。
