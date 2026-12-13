import { lstat, readFile, realpath } from "node:fs/promises"
import { join } from "node:path"
import ts from "typescript"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"
import { palettes, themeChromeChoices } from "@docs-sdk-dev/core/theme"
import { createSource, replaceSource, withSourceLock } from "./source-write.js"

const filename = "docs.config.ts"
const fields = {
  title: ["site", "title"],
  preset: ["site", "theme", "preset"],
  appearance: ["site", "theme", "appearance"],
  appearancePlacement: ["site", "theme", "chrome", "appearance"],
  header: ["site", "theme", "chrome", "header"],
  footer: ["site", "theme", "chrome", "footer"],
  mobileFooter: ["site", "theme", "chrome", "mobileFooter"],
  footerAgentResources: ["site", "theme", "chrome", "footerAgentResources"],
  mobileOutline: ["site", "theme", "chrome", "mobileOutline"],
  sections: ["site", "theme", "chrome", "sections"],
  titleNavigation: ["site", "theme", "chrome", "titleNavigation"],
  bottomNavigation: ["site", "theme", "chrome", "bottomNavigation"],
  selectorStyle: ["site", "theme", "chrome", "selectorStyle"],
  search: ["site", "theme", "chrome", "search"],
  headingAnchors: ["site", "theme", "chrome", "headingAnchors"],
  openAsMarkdown: ["site", "theme", "chrome", "openAsMarkdown"],
  scrollToTop: ["site", "theme", "chrome", "scrollToTop"],
  palette: ["site", "theme", "palette"],
  accent: ["site", "theme", "accent"],
  neutral: ["site", "theme", "neutral"],
  canvas: ["site", "theme", "tokens", "colors", "canvas", "light"],
  elevated: ["site", "theme", "tokens", "colors", "elevated", "light"],
  surface: ["site", "theme", "tokens", "colors", "surface", "light"],
  radius: ["site", "theme", "tokens", "shape", "panelRadius"],
} as const
const { appearance: appearancePositions, ...chromeChoices } = themeChromeChoices
const options: Partial<Record<keyof typeof fields, readonly string[]>> = {
  preset: ["default", "uisdk"],
  palette: Object.keys(palettes),
  appearance: ["system", "light", "dark"],
  appearancePlacement: appearancePositions,
  ...chromeChoices,
}
type ConfigEdit = { expected: string; candidate: string }

function invalid(message: string) {
  return new DocsError("DOCS_DEV_CONFIG", message, { source: filename })
}

async function currentConfig(root: string) {
  const path = join(await realpath(root), filename)
  const info = await lstat(path).catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (!info) return { path, source: "export default {}\n", revision: "missing" }
  if (!info.isFile() || (await realpath(path)) !== path)
    throw invalid("Expected a locally owned docs.config.ts.")
  const source = await readFile(path, "utf8")
  return { path, source, revision: digest(source) }
}

function unwrap(expression: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(expression) || ts.isSatisfiesExpression(expression))
    expression = expression.expression
  return expression
}

function configObject(source: string) {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true)
  const entry = file.statements.find(ts.isExportAssignment)
  const expression = entry && !entry.isExportEquals ? unwrap(entry.expression) : undefined
  const candidate =
    expression &&
    ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "defineConfig" &&
    expression.arguments.length === 1
      ? unwrap(expression.arguments[0]!)
      : expression
  return candidate && ts.isObjectLiteralExpression(candidate) ? candidate : undefined
}

function literalProperty(object: ts.ObjectLiteralExpression, key: string) {
  let match: ts.PropertyAssignment | undefined
  for (const property of object.properties) {
    if (
      ts.isSpreadAssignment(property) ||
      !property.name ||
      ts.isComputedPropertyName(property.name)
    )
      throw invalid("Use the source editor for settings assembled dynamically.")
    const name = property.name
    if ((ts.isIdentifier(name) || ts.isStringLiteral(name)) && name.text === key) {
      if (match || !ts.isPropertyAssignment(property))
        throw invalid("Use the source editor for settings assembled dynamically.")
      match = property
    }
  }
  return match
}

export function devConfigDraft(source: string) {
  const config = configObject(source)
  const values: Record<string, string> = {}
  const editable: string[] = []
  if (!config) return { values, editable }
  for (const [key, path] of Object.entries(fields)) {
    try {
      let node: ts.Expression | undefined = config
      for (const part of path) {
        if (node === undefined) break
        if (!ts.isObjectLiteralExpression(node)) throw invalid("Expected a literal object.")
        const property = literalProperty(node, part)
        node = property && unwrap(property.initializer)
      }
      if (node && !ts.isStringLiteral(node)) continue
      if (node) values[key] = node.text
      editable.push(key)
    } catch {
      // A computed branch is editable through the source editor.
    }
  }
  return { values, editable }
}

export async function readDevConfig(root: string) {
  const { source, revision } = await currentConfig(root)
  return { file: filename, source, revision, ...devConfigDraft(source) }
}

function validateValue(key: keyof typeof fields, value: string) {
  const allowed = options[key]
  if (allowed && !allowed.includes(value)) throw invalid("Choose a supported value.")
  if (
    ["canvas", "elevated", "article", "surface", "accent", "neutral"].includes(key) &&
    !/^#[a-f0-9]{6}$/i.test(value)
  )
    throw invalid("Enter a six-digit hex color.")
  if (key === "radius" && !/^\d{1,2}px$/.test(value))
    throw invalid("Enter a panel radius between 0px and 99px.")
}

export function patchDevConfig(source: string, field: string, value: string) {
  if (typeof source !== "string" || typeof value !== "string" || !Object.hasOwn(fields, field))
    throw invalid("Choose a supported configuration field.")
  const key = field as keyof typeof fields
  validateValue(key, value)

  const object = configObject(source)
  if (!object || !devConfigDraft(source).editable.includes(key))
    throw invalid("Use the source editor to edit this configuration.")
  let parent = object
  const path = fields[key]
  for (const [index, part] of path.entries()) {
    const property = literalProperty(parent, part)
    if (!property) {
      const remainder = path
        .slice(index + 1)
        .reduceRight((child, name) => `{ ${name}: ${child} }`, JSON.stringify(value))
      const start = parent.getStart() + 1
      const indent = source.slice(0, parent.getStart()).match(/(?:^|\n)([\t ]*)[^\n]*$/)?.[1] ?? ""
      return (
        source.slice(0, start) +
        (source[start] === "\n"
          ? `\n${indent}  ${part}: ${remainder},`
          : ` ${part}: ${remainder},${source[start] === " " ? "" : " "}`) +
        source.slice(start)
      )
    }
    const node = unwrap(property.initializer)
    if (index === path.length - 1)
      return source.slice(0, node.getStart()) + JSON.stringify(value) + source.slice(node.end)
    if (!ts.isObjectLiteralExpression(node)) break
    parent = node
  }
  throw invalid("Use the source editor to edit this configuration.")
}

async function review(root: string, { expected, candidate }: ConfigEdit) {
  const current = await currentConfig(root)
  if (expected !== current.revision)
    throw invalid("The configuration changed on disk. Reload it before saving.")
  if (typeof candidate !== "string") throw invalid("Expected configuration source text.")
  const diagnostics = ts.transpileModule(candidate, {
    fileName: filename,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext },
  }).diagnostics
  const error = diagnostics?.find((item) => item.category === ts.DiagnosticCategory.Error)
  if (error) throw invalid(ts.flattenDiagnosticMessageText(error.messageText, "\n"))
  const parsed = ts.createSourceFile(filename, candidate, ts.ScriptTarget.Latest, true)
  const hasDefault = parsed.statements.some(
    (statement) =>
      (ts.isExportAssignment(statement) && !statement.isExportEquals) ||
      (ts.canHaveModifiers(statement) &&
        ts
          .getModifiers(statement)
          ?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)) ||
      (ts.isExportDeclaration(statement) &&
        statement.exportClause &&
        ts.isNamedExports(statement.exportClause) &&
        statement.exportClause.elements.some((entry) => entry.name.text === "default")),
  )
  if (!hasDefault) throw invalid("Export a Docs configuration as the default.")
  const before = devConfigDraft(current.source).values
  for (const [field, value] of Object.entries(devConfigDraft(candidate).values))
    if (field !== "preset" && before[field] !== value)
      validateValue(field as keyof typeof fields, value)
  return {
    ...current,
    candidate,
    review: digest(canonicalJson([current.revision, candidate])),
  }
}

export async function previewDevConfig(root: string, edit: ConfigEdit) {
  const checked = await review(root, edit)
  return { before: checked.source, candidate: checked.candidate, review: checked.review }
}

export function saveDevConfig(root: string, edit: ConfigEdit & { review: string }) {
  return withSourceLock(root, async () => {
    const checked = await review(root, edit)
    if (edit.review !== checked.review) throw invalid("Review the current draft before saving.")
    if (checked.revision === "missing") await createSource(checked.path, checked.candidate)
    else if (checked.source !== checked.candidate)
      await replaceSource(checked.path, filename, checked.revision, checked.candidate)
    return {
      file: filename,
      revision: digest(checked.candidate),
      ...devConfigDraft(checked.candidate),
    }
  })
}
