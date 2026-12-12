---
dimensions: { locale: zh-CN }
description: "升级前比较已安装文档的导出项，并定位 TypeScript 新增的诊断。"
---

# 在应用中检查升级影响

在同一个工作区内保留两个独立的安装目录。安装同一软件包的新旧版本，两个版本均需提供[文档模块](/zh-CN/sdk/package-guides/)。在两个目录中保留相同的使用方文件，避免其他改动影响比较。

```sh
docs upgrade-guide widgets --before baseline --after candidate --format markdown
docs upgrade-guide widgets --before baseline --after candidate --file src/app.ts --migration migration --example setup --json
```

在 CLI 旁安装 `@docs-sdk-dev/linker`。使用 `--file` 时还需安装 `@docs-sdk-dev/typescript`，并选择可信的工作区。文件路径相对于两个安装目录，可以重复指定。检查使用严格的 NodeNext 设置和 React JSX，跳过库检查。若项目配置了路径别名或其他 JSX 运行时，尤其需要再运行应用自己的类型检查。

## 阅读检查结果

先检查新增诊断和能追溯到导出声明的使用位置，再复核过时引用与移除的版本。未经检查的变更需要人工确认。未找到使用位置的结论仅限于指定文件。动态访问和无法匹配的声明会限制判断范围。

用 `--context '{"locale":"en"}'` 指定版本，从软件包公开导出项中选择迁移指南和示例。JSON 包含两个清单摘要。再次复核时，传入独立保存的 `--before-pin` 和 `--after-pin`，摘要不符则停止比较。命令只读取本地安装，不修改两个目录。
