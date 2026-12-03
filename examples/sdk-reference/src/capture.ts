import { createHash } from "node:crypto"
import { relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { extractSdkExports } from "@docs-sdk-dev/typescript"

const repository = fileURLToPath(new URL("../../../", import.meta.url))
const specifier = "@docs-sdk-dev/site/config"
const consumer = fileURLToPath(import.meta.url)
const options: ts.CompilerOptions = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
}
const entry = ts.resolveModuleName(
  specifier,
  consumer,
  options,
  ts.sys,
  undefined,
  undefined,
  ts.ModuleKind.ESNext,
).resolvedModule
if (!entry)
  throw new Error(`Cannot resolve ${specifier}. Build the workspace packages before capture.`)

const program = ts.createProgram([entry.resolvedFileName], options)
const facts = extractSdkExports(
  program,
  {
    source: entry.resolvedFileName,
    scope: "sdk/site-config",
    exports: ["defineConfig", "DocsConfig", "ThemePreset"],
  },
  (file) => ({
    source: relative(repository, file.fileName).split(sep).join("/"),
    revision: createHash("sha256").update(file.text).digest("hex"),
  }),
)
process.stdout.write(JSON.stringify(facts, null, 2) + "\n")
