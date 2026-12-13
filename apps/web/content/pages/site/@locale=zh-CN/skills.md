---
description: "从本地或固定在 GitHub 提交上的标准 Agent Skills 发布目录页和参考文档。"
---

# 发布 Agent Skills

`skillDocs()` 把标准 [Agent Skills](https://agentskills.io/specification) 转换为文档。每个 `SKILL.md` 生成一个页面，包含名称、描述、安装命令、原始说明和来源信息。`references/` 目录中的每个 Markdown 文件生成一个子页面，目录页会列出所有 Skill。Skill 文件保持原样，无需添加 Docs SDK 的 frontmatter 或组件。

在 `docs.config.ts` 中添加扩展：

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [skillDocs({ repository: "acme/handbook" })],
})
```

运行 `docs build`，然后打开 `/skills/`。未配置 `sources` 时，扩展会查找项目中的所有 `SKILL.md`，并跳过 `public/`、`dist/`、依赖目录、隐藏目录和 `content/sources/`。如果 `skills/release-notes/SKILL.md` 带有 `references/style.md`，会发布以下内容：

| 路由                                    | 内容                                               |
| --------------------------------------- | -------------------------------------------------- |
| `/skills/`                              | 目录页，列出每个 Skill 的标题和描述                |
| `/skills/release-notes/`                | Skill 页面                                         |
| `/skills/release-notes/style/`          | 参考页面                                           |
| `/skill-files/skills/release-notes/...` | 原始 `SKILL.md`、参考文件，以及 Skill 链接到的文件 |

侧边栏显示目录页，并为每个 Skill 显示一个包含其参考页面的文件夹。`repository` 用于生成安装命令 `npx skills add acme/handbook --skill release-notes` 和仓库链接。省略它时，本地 Skill 的页面不显示安装命令。

## 选择要发布的 Skill [#choose-the-skills-to-publish]

`sources` 中的每一项通过 `include` 和 `exclude` glob 选择 `SKILL.md` 文件。用 `label` 在目录页中为这一项的 Skill 分组，用 `namespace` 把它们放到单独的路由段下。

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"

skillDocs({
  sources: [
    { include: "skills/*/SKILL.md", label: "Team skills", repository: "acme/handbook" },
    { include: "experimental/**/SKILL.md", exclude: "experimental/drafts/**", namespace: "labs" },
  ],
})
```

Skill 的路由是 `/<scope>/<namespace>/<name>/`。名称取自 frontmatter，因此移动目录不会改变路由。同一命名空间中出现两个同名 Skill 时，构建会以 `DOCS_SKILL_CONFLICT` 停止。为其中一项设置 `namespace` 即可同时发布两者。用 `scope` 修改目录页路由，用 `title` 和 `description` 修改其标题和简介。

构建会检查规范要求的字段。缺少 `description`、`name` 不合法或名称与 Skill 所在目录不一致时，构建会在对应文件处以 `DOCS_SKILL_INVALID` 停止。

## 从 GitHub 加载 Skill [#load-skills-from-github]

远程 Skill 与其他来源一样使用[固定的 Git 目录](/sdk/sources/#rebuild-git-source)。在 `docs.sources.json` 中声明仓库、提交和目录，并设置 `providerInputs: true`，让 Source 可以读取这些文件：

```json title="docs.sources.json"
{
  "schemaVersion": 1,
  "sources": {
    "anthropic-skills": {
      "repository": "https://github.com/anthropics/skills",
      "ref": "c82f95bc9d46711013adb11f692bcd915f559ce0",
      "directory": "skills/mcp-builder",
      "providerInputs": true
    }
  }
}
```

运行 `docs sources sync anthropic-skills`，并提交它写入的 `anthropic-skills.git-lock.json`。然后按名称选择这个来源：

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"

skillDocs({
  sources: [{ include: "skills/*/SKILL.md" }, { git: "anthropic-skills", namespace: "anthropic" }],
})
```

页面会显示仓库、锁定提交下的文件链接和提交哈希，安装命令使用该 GitHub 仓库。没有这些文件的构建机器需要先运行 `docs sources restore anthropic-skills`。修改 `ref` 后再次运行 `sync`。[Skill 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/skill-docs)同时发布了一个本地 Skill 和这个上游 Skill。

Git Skill 必须带有许可条款才能转载。构建接受 frontmatter 中的 `license` 字段，或 Skill 目录中的 `LICENSE`、`COPYING` 文件，并随 Skill 一起发布该文件。如果上游条款位于其他位置，请确认其允许转载，然后在该项中记录，例如 `license: "CC-BY-4.0"`。三者都没有时，构建会以 `DOCS_SKILL_LICENSE` 停止。

## Skill 内容如何发布 [#how-skill-content-is-published]

Skill 文件只会被展示，不会被执行。`{{context.version}}` 这样的值标记、指令和 MDX 语法都保留为文本；与其他 Markdown 一样，原始 HTML 会从 Web 页面中移除。扩展不会运行脚本，也会忽略规范之外的 frontmatter 字段，例如 `draft`、`access` 或 `template`。

相对链接在 Skill 内解析：

- 指向 Skill 本身或其参考文件的链接会打开对应页面，并保留锚点。
- 指向 Skill 目录中其他文件的链接或图片，会把该文件发布到 `/skill-files/` 下并链接过去。隐藏文件和超过 8 MiB 的文件不会发布。
- 对于托管在 GitHub 上的 Git Skill，其他链接会打开锁定提交下的 GitHub 文件。
- 其余链接（包括离开 Skill 目录的链接）会变成纯文本，并由 `docs diagnostics` 报告为 `DOCS_SKILL_LINK`。

只有 Skill 目录内的文件才可能被发布，因此项目中的其他文件不会公开。在 Skill 目录内，构建只发布 `SKILL.md`、参考文件、许可文件，以及 Skill 链接到的文件。删除链接即可让对应文件不被发布。

## 修改 Skill 页面 [#change-the-skill-page]

默认 Skill 页面使用 `skillTemplate()`，其章节为 `skill-overview`、`skill-install`、`body`（原始说明）、`skill-references` 和 `skill-source`。继承它即可添加章节或调整顺序：

```ts title="docs.config.ts"
import { markdown } from "@docs-sdk-dev/core"
import { extendTemplate } from "@docs-sdk-dev/core/authoring"
import { skillDocs, skillTemplate } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [
    skillDocs({
      template: extendTemplate(skillTemplate(), {
        id: "team-skill",
        source: "docs.config.ts",
        order: ["skill-overview", "support", "skill-install", "body"],
        sections: [
          {
            id: "support",
            title: "Support",
            build: ({ data }) =>
              data.kind === "skill" ? markdown(`Ask #agents about ${data.name}.`) : null,
          },
        ],
      }),
    }),
  ],
})
```

未列入 `order` 的章节排在已列出章节之后。模板接收 `SkillPageData`，其中包含 Skill 的 frontmatter 字段、参考文件、安装命令和来源。传入一个完整的自定义模板即可替换整个页面；也可以从 `skillCatalogTemplate()` 开始，通过 `catalogTemplate` 替换目录页。

在 Web 上，References 和 Source 章节作为 `references` 和 `source` [展示项](/site/presentation/)显示在大纲旁，指向仓库和原始 `SKILL.md` 的链接作为 `links` 显示在描述下方。发布的 Markdown 仍在原位置保留这两个章节。可以在 `site.theme.presentation` 中移动或隐藏它们，或在模板上设置 `presentation.items`，例如 `{ source: { region: "article.after" }, links: false }`。

用 `install: (skill) => ...` 修改安装命令，或用 `install: false` 隐藏它。如果要把这些页面放进项目自己的导航，而不是使用生成的侧边栏，请设置 `navigation: false`。
