import { lstat, readFile, realpath } from "node:fs/promises"
import { join } from "node:path"
import ts from "typescript"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"
import {
  palettes,
  resolveTheme,
  themeChromeChoices,
  type ChromeItem,
  type SiteThemeChrome,
} from "@docs-sdk-dev/core/theme"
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
  density: ["site", "theme", "density"],
  darkCanvas: ["site", "theme", "tokens", "colors", "canvas", "dark"],
  darkElevated: ["site", "theme", "tokens", "colors", "elevated", "dark"],
  darkSurface: ["site", "theme", "tokens", "colors", "surface", "dark"],
  bodyFont: ["site", "theme", "tokens", "typography", "body"],
  headingFont: ["site", "theme", "tokens", "typography", "heading"],
  codeFont: ["site", "theme", "tokens", "typography", "code"],
  bodySize: ["site", "theme", "tokens", "typography", "bodySize"],
  contentWidth: ["site", "theme", "tokens", "layout", "contentWidth"],
  sidebarWidth: ["site", "theme", "tokens", "layout", "sidebarWidth"],
  gap: ["site", "theme", "tokens", "layout", "columnGap"],
  duration: ["site", "theme", "tokens", "motion", "duration"],
  canvas: ["site", "theme", "tokens", "colors", "canvas", "light"],
  elevated: ["site", "theme", "tokens", "colors", "elevated", "light"],
  surface: ["site", "theme", "tokens", "colors", "surface", "light"],
  radius: ["site", "theme", "tokens", "shape", "panelRadius"],
} as const
const { appearance: appearancePositions, ...chromeChoices } = themeChromeChoices
const options: Partial<Record<keyof typeof fields, readonly string[]>> = {
  preset: ["default", "uisdk"],
  palette: Object.keys(palettes),
  density: ["comfortable", "compact"],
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

function literalProperty(object: ts.ObjectLiteralExpression, key: string, descend = false) {
  let match: ts.PropertyAssignment | undefined
  let spread = false
  for (const property of object.properties) {
    // A later explicit object owns its entire branch, e.g. { ...brand,
    // chrome: { regions: ... } }. Never insert through a spread, remove
    // an override, or edit a branch that a later spread might replace.
    if (descend && !match && ts.isSpreadAssignment(property)) {
      spread = true
      continue
    }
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
  if (spread && !match) throw invalid("Use the source editor for settings assembled dynamically.")
  return match
}

// Only copy literal theme settings. Never execute the project to preview or export a draft.
function literalSettings(node: ts.Expression): unknown {
  if (ts.isStringLiteral(node)) return node.text
  if (!ts.isObjectLiteralExpression(node)) return undefined
  return Object.fromEntries(
    node.properties.flatMap((property) => {
      if (
        !ts.isPropertyAssignment(property) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      )
        return []
      const value = literalSettings(unwrap(property.initializer))
      return value === undefined ? [] : [[property.name.text, value]]
    }),
  )
}

export function devConfigDraft(source: string) {
  const config = configObject(source)
  const values: Record<string, string> = {}
  const editable: string[] = []
  const theme: Record<string, unknown> = {}
  const chrome: Record<string, string> = {}
  if (!config) return { values, editable, theme }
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
      if (node) {
        values[key] = node.text
        if (path[2] === "chrome") chrome[path[3]] = node.text
        else if (path[2] && path[2] !== "tokens") theme[path[2]] = node.text
      }
      editable.push(key)
    } catch {
      // A computed branch is editable through the source editor.
    }
  }
  if (Object.keys(chrome).length) theme.chrome = chrome
  try {
    let node: ts.Expression | undefined = config
    for (const part of ["site", "theme", "tokens"]) {
      if (!node || !ts.isObjectLiteralExpression(node)) break
      const property = literalProperty(node, part)
      node = property && unwrap(property.initializer)
      if (part === "tokens" && node) Object.assign(theme, { tokens: literalSettings(node) })
    }
  } catch {
    // Dynamic settings stay owned by the source editor.
  }
  return { values, editable, theme }
}

export async function readDevConfig(root: string) {
  const { source, revision } = await currentConfig(root)
  return { file: filename, source, revision, ...devConfigDraft(source) }
}

function validateValue(key: keyof typeof fields, value: string) {
  const allowed = options[key]
  if (allowed && !allowed.includes(value)) throw invalid("Choose a supported value.")
  if (
    [
      "canvas",
      "elevated",
      "surface",
      "darkCanvas",
      "darkElevated",
      "darkSurface",
      "accent",
      "neutral",
    ].includes(key) &&
    !/^#[a-f0-9]{6}$/i.test(value)
  )
    throw invalid("Enter a six-digit hex color.")
  const path = fields[key]
  if (path[2] === "tokens" && path.length === 5)
    resolveTheme({ tokens: { [path[3]]: { [path[4]]: value } } })
}

export function patchDevConfig(source: string, field: string, value: string | null) {
  if (
    typeof source !== "string" ||
    (value !== null && typeof value !== "string") ||
    !Object.hasOwn(fields, field)
  )
    throw invalid("Choose a supported configuration field.")
  const key = field as keyof typeof fields
  if (value !== null) validateValue(key, value)

  const object = configObject(source)
  if (!object || !devConfigDraft(source).editable.includes(key))
    throw invalid("Use the source editor to edit this configuration.")
  return patchLiteral(source, object, fields[key], value)
}

function patchLiteral(
  source: string,
  object: ts.ObjectLiteralExpression,
  path: readonly (string | number)[],
  value: unknown,
) {
  let parent: ts.Expression = object
  for (const [index, part] of path.entries()) {
    if (typeof part === "number") {
      if (!ts.isArrayLiteralExpression(parent) || !parent.elements[part]) break
      parent = unwrap(parent.elements[part])
      continue
    }
    if (!ts.isObjectLiteralExpression(parent)) break
    const property = literalProperty(parent, part, index < path.length - 1)
    if (!property) {
      if (path.slice(index).some((segment) => typeof segment === "number")) break
      if (value === null) return source
      const remainder = path
        .slice(index + 1)
        .reduceRight((child, name) => `{ ${name}: ${child} }`, JSON.stringify(value))
      const start = parent.getStart() + 1
      const indent = source.slice(0, parent.getStart()).match(/(?:^|\n)([\t ]*)[^\n]*$/)?.[1] ?? ""
      const newline = source.slice(start, start + 2).match(/^\r?\n/)?.[0]
      return (
        source.slice(0, start) +
        (newline
          ? `${newline}${indent}  ${part}: ${remainder},`
          : ` ${part}: ${remainder},${source[start] === " " ? "" : " "}`) +
        source.slice(start)
      )
    }
    const node = unwrap(property.initializer)
    if (index === path.length - 1 && value === null) {
      const comma = parent
        .getChildren()
        .find((node) => node.kind === ts.SyntaxKind.SyntaxList)
        ?.getChildren()
        .find((token) => token.kind === ts.SyntaxKind.CommaToken && token.pos === property.end)
      const end = comma?.end ?? property.end
      const start = source.slice(property.pos, property.getStart()).trim()
        ? property.getStart()
        : property.pos
      return source.slice(0, start) + source.slice(end)
    }
    if (index === path.length - 1) {
      const start = node.getStart()
      const literal = JSON.stringify(value)
      const replacement =
        typeof value === "string" && source[start] === "'"
          ? "'" + literal.slice(1, -1).replaceAll("'", "\\'") + "'"
          : literal
      return source.slice(0, start) + replacement + source.slice(node.end)
    }
    parent = node
  }
  throw invalid("Use the source editor to edit this configuration.")
}

const regionsPath = ["site", "theme", "chrome", "regions"] as const
type ChromeRegions = NonNullable<SiteThemeChrome["regions"]>

function regionLiteral(expression: ts.Expression): unknown {
  const node = unwrap(expression)
  if (ts.isStringLiteral(node)) return node.text
  if (ts.isNumericLiteral(node)) return Number(node.text)
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(regionLiteral)
  if (ts.isObjectLiteralExpression(node)) {
    const values = new Map<string, unknown>()
    for (const property of node.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ||
        values.has(property.name.text)
      )
        throw invalid("Use the source editor for computed layout settings.")
      values.set(property.name.text, regionLiteral(property.initializer))
    }
    return Object.fromEntries(values)
  }
  throw invalid("Use the source editor for computed layout settings.")
}

function validateRegions(value: unknown): ChromeRegions {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw invalid("Expected a map of layout regions.")
  const regions = value as ChromeRegions
  resolveTheme({ chrome: { regions } })
  return regions
}

function layoutRegions(source: string): ChromeRegions {
  let node: ts.Expression | undefined = configObject(source)
  if (!node) throw invalid("Use the source editor for computed layout settings.")
  for (const part of regionsPath) {
    if (!ts.isObjectLiteralExpression(node))
      throw invalid("Use the source editor for computed layout settings.")
    const property = literalProperty(node, part, true)
    if (!property) return {}
    node = unwrap(property.initializer)
  }
  return validateRegions(regionLiteral(node))
}

export async function readDevLayout(root: string) {
  const { source, revision } = await currentConfig(root)
  return { revision, regions: layoutRegions(source) }
}

// A field edit should leave the surrounding array, comments and other items intact.
function layoutEdits(
  name: string,
  previous: readonly ChromeItem[] | undefined,
  next: readonly ChromeItem[],
) {
  const path = [...regionsPath, name]
  const replace = [{ path, value: next }]
  if (!previous || previous.length !== next.length) return replace
  const changed = next.flatMap((item, index) =>
    canonicalJson(item) === canonicalJson(previous[index]) ? [] : [index],
  )
  if (!changed.length) return []
  if (changed.length > 1) return replace
  const index = changed[0]!
  const before: Record<string, unknown> = previous[index]!
  const after: Record<string, unknown> = next[index]!
  if (!["view", "dimension", "href"].some((key) => key in before && key in after)) return replace
  const edits = []
  for (const key of Object.keys({ ...before, ...after })) {
    if (canonicalJson(before[key] ?? null) === canonicalJson(after[key] ?? null)) continue
    if (!["view", "dimension", "href", "label", "presentation"].includes(key)) return replace
    edits.push({ path: [...path, index, key], value: after[key] ?? null })
  }
  return edits
}

export function saveDevLayout(root: string, expected: unknown, changes: unknown) {
  return withSourceLock(root, async () => {
    const current = await currentConfig(root)
    if (expected !== current.revision)
      throw invalid("The configuration changed on disk. Reload it before editing the layout.")
    const patch = validateRegions(changes)
    const previous: Record<string, readonly ChromeItem[]> = layoutRegions(current.source)
    const regions = validateRegions({ ...previous, ...patch })
    let candidate = current.source
    for (const [name, items] of Object.entries(patch)) {
      for (const edit of layoutEdits(name, previous[name], items)) {
        candidate = patchLiteral(candidate, configObject(candidate)!, edit.path, edit.value)
      }
    }
    if (canonicalJson(layoutRegions(candidate)) !== canonicalJson(regions))
      throw invalid("Use the source editor for this layout change.")
    if (current.revision === "missing") await createSource(current.path, candidate)
    else if (candidate !== current.source)
      await replaceSource(current.path, filename, current.revision, candidate)
    return { revision: digest(candidate), regions }
  })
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
