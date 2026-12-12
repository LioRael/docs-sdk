---
description: "预览 Fumadocs 迁移，保留旧 URL，并应用已复核的文件。"
---

# 迁移已有手册

从能读取源内容的项目开始。先检查导航元数据、公开 URL 前缀、支持的语言和自定义 MDX 组件。验证发布路由前，先保留原项目。

```sh
docs migrate fumadocs content/docs --source-base /docs --scope handbook --preview
```

预览会列出页面、计划写入的文件、重定向和带位置的诊断。一页可能依赖暂时无法写入的另一页。解决所报依赖，或为原有托管页面保留可维护的 Markdown 投影。逐一检查代码和自定义 MDX 元素。

## 应用已复核的方案 [#apply-a-reviewed-plan]

使用相同的迁移命令，加上 `--write --expected-plan <planRevision>`，传入预览返回的修订版。保留相同的来源、路由和语言选项。复核已过期时应重新生成方案。检查候选文件，将生成的重定向注册到目标配置。

运行 `docs validate` 和 `docs check`。Site 用 `docs build` 构建，Next 入门项目用 `npm run build`。Next 入门项目会将已发布的重定向载入路由。打开一条旧路由，沿链接进入译文，再验证目标页的一个锚点。同时用浏览器和 `docs context` 读取至少一篇迁移后的页面，以发现缺失的可移植投影。

运行 `docs migrate --help` 查看 CLI 支持的导入器。对于 Mintlify、Docusaurus、Starlight、VitePress、Nextra、GitBook 或 Lenso Docs，到[命令目录](/zh-CN/reference/cli/commands/)核对对应来源模式。格式诊断和映射支持各不相同。先做只读预览，再确认规划器在这个项目中能迁移哪些内容。

## 导入 GitBook Git Sync 项目 [#import-a-gitbook-git-sync-project]

以本地 Git Sync 工作树为来源。`.gitbook.yaml` 提供内容根目录、自定义 README、目录及重定向。将旧站点的部署路径传给 `--source-base`。

```sh
docs migrate gitbook book --scope kb --source-base /handbook --preview
docs migrate gitbook book --scope kb --source-base /handbook --write --expected-plan <planRevision>
```

先查看预览诊断中不受支持的指令。应用后，将 `content/pages/kb/redirects.ts` 的导出合入现有配置。把 `migratedAssets` 登记到 `sources`，把 `migratedRedirects` 登记到 `redirects`，把 `migratedNavigation` 登记到 `site.navigation.views.sidebar`。构建后，沿旧路由验证附件和显式标题锚点。

撤销时保留已复核的工作树，移除生成的配置导入，再用相同的迁移命令和 `--undo --expected-plan <planRevision>` 撤销。CLI 会核对生成文件的内容，并拒绝覆盖本地编辑。

## 迁移旧社交分享图设置 [#move-legacy-social-image-settings]

继续用 `site.title` 和 `site.url` 标识项目及部署地址。已有 `site.image` 仍然有效。若想把图片移到内容侧，可将文件放在 `content/og.png`，或在 `content/metadata.ts` 用 `defineMetadata` 声明。需要保留图片现有的公开 URL 时，使用后者。修改面向爬虫的 URL 前，参考[元数据指南](/zh-CN/site/metadata/)，了解自动卡片和当前的公开索引策略。

顶层 `metadata` 字段现在遵循 Metadata API。应用数据可以放在 `meta` 或应用拥有的其他 frontmatter 字段。

## 保留现有的译文审核记录 [#preserve-existing-translation-reviews]

升级前，用旧编译器基于当前内容构建并保留完整的本地发布物，包括产物清单和语义索引。然后在文档项目中使用新版 CLI 执行以下命令。

```sh
docs derivations migrate /path/to/legacy/site --json > derivations.candidate.json
```

导出会按来源和目标版本保留原先确认的来源修订，包括已经过期的记录。检查候选文件，将其保存为 `docs.derivations.json`。如果项目已有派生确认记录，按版本合并检查，解决冲突后再替换原文件。

用 `derivation: { from: "en", track: "authored" }` 声明原有的来源语言策略，把 `en` 换成项目实际使用的来源语言。若旧集合条目使用不同的来源上下文，添加等效的 `derivedFrom` 引用并指定 `track: "authored"`。移除旧的 `translatedFrom` 和集合条目的 `translation` 字段。编辑正文或确认记录前，运行新的[派生报告](/zh-CN/site/editions/)，与迁移前的状态报告对照。

如果现有主题依赖自动显示的元数据表格，请用 `showMetadata` 选择需要展示的字段，并分别检查正文、可移植 Markdown 和 SEO 输出。

## 保留由原站渲染的页面 [#keep-a-page-on-its-original-host]

如果原站仍负责运行某个可执行 MDX 页面，可以使用 `@docs-sdk-dev/core/sources` 的 `hostedPages`，并将配置好的 Source 登记到 `sources`。为每页提供原始源文件路径、原始 URL 和单独的 Markdown 投影。Reader 和搜索使用投影，Site 可在读者请求时在沙箱框架中打开原页面。两份输入都会记录修订值。如果 Markdown 是整页导出，设置 `projectionFormat: "document"`，使相对链接以原始 URL 为基准。

## 加载迁移 Skill [#load-a-migration-skill]

[docs-site Skill](/zh-CN/agent/skills/) 为八种适配器提供共用迁移流程和各来源的说明。预览和应用选项以已安装的 CLI 为准。

## 迁移到文件式导航和主题文案 [#adopt-file-based-navigation-and-labels]

把现有的具名导航视图迁入 `content/navigation/<id>.navigation.ts`，以默认导出提供定义，然后移除 `site.navigation.views` 中重复的注册。保留视图 ID 和已保存偏好值所用的分组 ID。已通过 `_meta` 排序的目录可用 `nav.directory` 组合，产品偏好值可用 `fromNavigation` 派生。

如果整份主题字典只提供内置的英语、法语或简体中文文案，可以移除它。需要自定义的键可以迁入 `site/labels/<locale>.json`，也可以保留在 `site.labels` 中作程序化覆盖。发布前对照原站点，核对 URL、语言替代链接、产品入口和已保存的阅读偏好。
