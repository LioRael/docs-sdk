---
description: "了解 Docs Site 项目的目录，以及应该修改哪些文件。"
---

# 项目结构

如果站点由项目脚手架生成，请在包含 `package.json` 的目录中工作。

| 路径                             | 用途                                                    |
| -------------------------------- | ------------------------------------------------------- |
| `content/`                       | 文档页面和资源                                          |
| `content/guide/_meta.ts`         | 可选的指南排序、标签和默认设置                          |
| `docs.config.ts`                 | 可选的站点名称、路由、主题、访问策略等项目设置          |
| `content/products.navigation.ts` | 可选的具名产品导航                                      |
| `site/`                          | 可选的 `theme.tsx`，以及位于 `labels/` 中的主题文案覆盖 |
| `public/`                        | 直接作为静态资源提供的文件                              |
| `AGENTS.md`                      | 本项目给编码 Agent 的说明和参考资料                     |
| `dist/site/`                     | 用于部署的构建产物                                      |
| `.docs-sdk/`                     | 本地构建状态、快照和缓存                                |

资源可以放在使用它的页面旁，也可以在 `content/` 下按类型分组。Docs SDK 根据文件名识别资源，例如 `handbook.collection.ts`、`article.template.ts`、`products.navigation.ts` 和 `api.extension.ts`。需要存放文件时再创建目录。单页站点可以直接用 `content/index.md` 和默认配置。`content/pages/` 仍是兼容的页面根目录。

修改内容时，请编辑源文件。如果参考页由代码声明生成，就修改声明并重新构建；如果页面是手写的，就直接编辑页面。更多用法见[文档编写指南](/zh-CN/site/authoring/)。
