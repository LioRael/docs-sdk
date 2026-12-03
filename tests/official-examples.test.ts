import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import ts from "typescript"

test("official examples compile as consumers of the public packages", async () => {
  const pages = resolve("apps/web/content/pages")
  const project = await mkdtemp(join(tmpdir(), "official-docs-examples-"))
  try {
    await symlink(resolve("node_modules"), join(project, "node_modules"), "dir")
    const modules: string[] = []
    const reactModules: string[] = []
    for (const file of await readdir(pages, { recursive: true })) {
      if (!/\.mdx?$/.test(file)) continue
      const text = await readFile(join(pages, file), "utf8")
      for (const block of text.matchAll(/^```(ts|tsx|typescript|js|javascript|json)(?:[ \t]+(react))?\s*\n([\s\S]*?)^```$/gm)) {
        const [, language, framework, source] = block
        const line = text.slice(0, block.index).split("\n").length
        if (language === "json") {
          assert.doesNotThrow(() => JSON.parse(source!), file + ":" + line)
          continue
        }
        const ext = language === "tsx" ? "tsx" : ["js", "javascript"].includes(language!) ? "js" : "ts"
        const path = join(project, file.replaceAll("/", "-") + "-" + line + "." + ext)
        await writeFile(path, source!)
        if (framework === "react") reactModules.push(path)
        else modules.push(path)
      }
    }
    assert.ok(modules.length > 0)
    const options: ts.CompilerOptions = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2023, skipLibCheck: true, strict: true, noEmit: true, allowJs: true, checkJs: true,
      jsx: ts.JsxEmit.Preserve, jsxImportSource: "@solidjs/web", moduleDetection: ts.ModuleDetectionKind.Force,
      types: ["node"], typeRoots: [resolve("node_modules/@types")],
    }
    const diagnostics = [
      ...ts.getPreEmitDiagnostics(ts.createProgram(modules, options)),
      ...ts.getPreEmitDiagnostics(ts.createProgram(reactModules, { ...options, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "react" })),
    ]
    assert.equal(diagnostics.length, 0, ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: file => relative(project, file), getCurrentDirectory: () => project, getNewLine: () => "\n",
    }))
  } finally {
    await rm(project, { recursive: true, force: true })
  }
})
