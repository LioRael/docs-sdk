---
dimensions: { locale: zh-CN }
description: "查看 Site、Framework 和 SDK 的版本变化，选择升级检查。"
---

# 版本更新与兼容性

使用应用锁文件中的版本。复制官网示例前，先查看[运行时兼容表](/zh-CN/reference/compatibility/)和已安装包的公开导出。

| 版本  | 变化                                            | 升级检查                                                                                                         |
| ----- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 0.8.1 | 版本菜单靠近触发按钮，相邻侧栏链接自动分组。    | 在桌面和移动端切换语言，检查共享页面的入口。                                                                     |
| 0.8.0 | 主题插槽可以独立放置导航和版本控件。            | 如果目录侧栏消失，将 `site.theme.navigationPreset` 设为 `"sidebar"`，或[放置命名视图](/zh-CN/site/navigation/)。 |
| 0.7.1 | 调整了 Callout 的对齐、间距和主题颜色。         | 在明暗主题下检查自定义间距和颜色。                                                                               |
| 0.7.0 | 新建独立站点时附带首页。                        | 保留已有入口路由，按需启用入场动画。                                                                             |
| 0.6.0 | 移除 `defineView` 和 `values.providers`。       | 查询源记录用 `defineSourceView`，查询已发布的文档用 `defineDocumentView`，计算值改用 `values.computed`。         |
| 0.5.0 | Site 支持 React 渲染器，新增 Astro 宿主适配器。 | 切换渲染器前检查对等依赖版本和[宿主边界](/zh-CN/framework/hosts/)。                                              |

## 选择兼容性检查

应用应使用文档列出的公开包入口。内部入口、开发工具和实验选项可能独立变化。使用 1.0 之前的版本时，建议一起固定各包的精确版本，合并次版本升级前复核变化。

站点应保留上一版清单摘要并[检查变更](/zh-CN/agent/maintenance/)。带有文档导出的软件包可以[比较两次安装](/zh-CN/sdk/upgrade-guide/)。在候选版本的路由、链接和关键工作流通过检查前，保留旧部署。

[GitHub 版本列表](https://github.com/LioRael/docs-sdk/releases) · [Site 更新记录](https://github.com/LioRael/docs-sdk/blob/main/packages/site/CHANGELOG.md) · [Core 更新记录](https://github.com/LioRael/docs-sdk/blob/main/packages/core/CHANGELOG.md)
