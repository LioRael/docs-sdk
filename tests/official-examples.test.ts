import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import ts from "typescript"
import { generateProjectDeclarations } from "../packages/node/src/project-symbols.js"

test("official examples compile as consumers of the public packages", async () => {
  const pages = resolve("apps/web/content")
  const project = await mkdtemp(join(tmpdir(), "official-docs-examples-"))
  try {
    await symlink(resolve("node_modules"), join(project, "node_modules"), "dir")
    const modules = new Set<string>()
    let projectTypes: string | undefined
    const reactModules = new Set<string>()
    for (const file of await readdir(pages, { recursive: true })) {
      if (!/\.mdx?$/.test(file)) continue
      const text = await readFile(join(pages, file), "utf8")
      for (const block of text.matchAll(
        /^```(ts|tsx|typescript|js|javascript|json)((?:[ \t]+(?:react|title="[^"\n]+"))*)[ \t]*\n([\s\S]*?)^```$/gm,
      )) {
        const [, language, info = "", source] = block
        const label = info.match(/title="([^"\n]+)"/)
        const title = label?.[1]
        const react =
          (label ? info.replace(label[0], "") : info).trim() === "react" ||
          /@jsxImportSource\s+react\b/.test(source!) ||
          ts
            .preProcessFile(source!, true, true)
            .importedFiles.some(({ fileName }) =>
              /^(?:react(?:-dom)?|@docs-sdk-dev\/(?:react|next)|@ui-sdk\/react)(?:\/|$)/.test(
                fileName,
              ),
            )
        const line = text.slice(0, block.index).split("\n").length
        if (language === "json") {
          assert.doesNotThrow(() => JSON.parse(source!), file + ":" + line)
          continue
        }
        const ext =
          language === "tsx" ? "tsx" : ["js", "javascript"].includes(language!) ? "js" : "ts"
        const example = file.replaceAll("/", "-")
        const named = title && /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:tsx?|jsx?)$/.test(title)
        const path = named
          ? join(project, example, title)
          : join(project, example + "-" + line + "." + ext)
        assert.ok(
          !modules.has(path) && !reactModules.has(path),
          "Duplicate example file " + title + " in " + file,
        )
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, source!)
        if (source?.includes('from "./docs.generated.js"')) {
          projectTypes ??= await generateProjectDeclarations(dirname(pages))
          await writeFile(join(dirname(path), "docs.generated.d.ts"), projectTypes)
        }
        const target = react ? reactModules : modules
        target.add(path)
      }
    }
    assert.ok(modules.size > 0)
    const options: ts.CompilerOptions = {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2023,
      skipLibCheck: true,
      strict: true,
      noEmit: true,
      allowJs: true,
      checkJs: true,
      jsx: ts.JsxEmit.Preserve,
      jsxImportSource: "@solidjs/web",
      moduleDetection: ts.ModuleDetectionKind.Force,
      types: ["node"],
      typeRoots: [resolve("node_modules/@types")],
    }
    const diagnostics = [
      ...ts.getPreEmitDiagnostics(ts.createProgram([...modules], options)),
      ...ts.getPreEmitDiagnostics(
        ts.createProgram([...reactModules], {
          ...options,
          jsx: ts.JsxEmit.ReactJSX,
          jsxImportSource: "react",
        }),
      ),
    ]
    assert.equal(
      diagnostics.length,
      0,
      ts.formatDiagnostics(diagnostics, {
        getCanonicalFileName: (file) => relative(project, file),
        getCurrentDirectory: () => project,
        getNewLine: () => "\n",
      }),
    )
  } finally {
    await rm(project, { recursive: true, force: true })
  }
})
