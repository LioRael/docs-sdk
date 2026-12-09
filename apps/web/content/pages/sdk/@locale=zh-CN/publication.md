---
description: "导出可移植发布物，声明公开文档，并从实际使用方解析。"
---

# 将文档发布为依赖

软件包可以随附文档接口，而不必分发整个网站。在 `content/documentation.module.ts` 声明具名导出，内部文件即使移动，消费者仍可通过受支持的入口引用它。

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
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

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

## 发布带版本的 Skill [#publish-a-skill]

这些 Skill 示例需要当前发行中提供 `publish.skills()` 和独立 Reader 的 `skills` 入口。[软件包兼容性](/zh-CN/reference/compatibility/)

构建需要交付带版本的 Agent 指令及选定文档时，使用 `publish.skills()`。在项目清单填写包名与版本，并向 `docs.config.ts` 添加交付目标。

```ts title="docs.config.ts"
import { defineConfig, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: {
    targets: [
      publish.skills([
        {
          name: "garden-guide",
          description: "Maintain the garden watering schedule.",
          instructions: "Read the watering reference before changing the schedule.",
          references: [
            {
              name: "watering",
              document: { scope: "guide", id: "water" },
              section: "body",
            },
          ],
        },
      ]),
    ],
  },
})
```

创建含标题和正文的 `content/pages/guide/water.md`，然后构建。Skill 输出到 `delivery/skills/garden-guide/`，其中包括 `SKILL.md`、`references/watering.md` 和 `receipt.json`。页面有多个版本时，传入精确的身份维度。省略 `section` 会引用整页。缺少对应版本或小节时，交付失败。回执记录包、发布物、指令及参考资料的来源和摘要。通过 Skills CLI 从 Git 安装时，从仓库检出的文件中发现 Skill 目录。

## 审查已安装 Skill 的更新 [#review-skill-updates]

调用 `@docs-sdk-dev/reader/skills` 的 `reviewSkillUpdate`，传入 Skill 名、通过 `openPinnedReader` 独立固定的两个 Reader 以及本地安装的文件读取和 SHA-256 计算方法。本地 `read` 在文件缺失时返回 `undefined`，其他错误向上传递。

写文件之前检查 `changes`。`current` 表示文件已匹配候选版。`add`、`update` 和 `remove` 描述基线文件需要做的变更。`local-change` 表示既不同于基线也不同于候选版，需要审查。应用候选版之前检查 `hasLocalChanges`。宿主负责变更文件并决定如何保留或合并本地编辑。

## 在不使用 CLI 的情况下编译和发布 [#compile-a-portable-publication]

如果应用自行管理构建和存储，使用 Core 与固定修订版的 Reader。安装 `@docs-sdk-dev/core`，然后在脚本旁创建 `install.md`，写入 `Install the tools before starting.`。若已安装的 Core 提供 `@docs-sdk-dev/core/reader`，运行 `node publish.mjs`。工作区提供独立 Reader 时，运行 `node publish.mjs @docs-sdk-dev/reader`。

```js title="publish.mjs"
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import {
  canonicalJson,
  createCompiler,
  createManifest,
  documentMarkdown,
  sectionMarkdown,
} from "@docs-sdk-dev/core"

const readerEntry = process.argv[2] ?? "@docs-sdk-dev/core/reader"
const { openPinnedReader } = await import(readerEntry)
/** @param {string | Uint8Array} bytes */
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
const identity = { scope: "guide", id: "install" }

const compiler = createCompiler(async (path) => {
  const text = await readFile(path, "utf8")
  return { text, revision: sha256(text) }
})
const document = await compiler.page({ ...identity, title: "Install", file: "install.md" })
const manifest = createManifest([document], sha256(canonicalJson(document)))
const [page] = manifest.documents
const artifacts = new Map([
  ["manifest.json", canonicalJson(manifest) + "\n"],
  [page.markdown, documentMarkdown(document)],
])
for (const [index, entry] of page.sections.entries()) {
  artifacts.set(entry.markdown, sectionMarkdown(document.sections[index]))
}
const inventory =
  canonicalJson({
    schemaVersion: 1,
    buildRevision: manifest.buildRevision,
    files: Object.fromEntries(
      [...artifacts].map(([path, text]) => [
        path,
        { sha256: sha256(text), bytes: Buffer.byteLength(text) },
      ]),
    ),
  }) + "\n"

const directory = "dist/portable"
for (const [path, text] of artifacts) {
  const file = join(directory, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, text)
}
await writeFile(join(directory, "artifacts.json"), inventory)
const revision = sha256(inventory)
const { reader } = await openPinnedReader(revision, {
  readBytes: (/** @type {string} */ path) => readFile(join(directory, path)),
  sha256,
})
const result = await reader.read(identity, "body")
if (!result) throw new Error("Expected the installation section.")
console.log(revision, result.markdown)
```

脚本将页面、小节和 manifest 写入同一个本地目录。它在 `artifacts.json` 中记录 UTF-8 字节的摘要，再用已发布的 Reader 打开结果，输出通过验证的小节。将输出的清单 SHA-256 单独保存给消费者。这是一份最小的静态 Markdown 交付。若要并发发布或保留多个修订版，每版使用新目录，仅在验证通过后开放。消费者需要查询事实或搜索时，再添加语义分片或搜索索引。
