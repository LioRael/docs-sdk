import {
  DocsError,
  type AuthoredPageData,
  type Content,
  type NativePageView,
  type Provenance,
} from "@docs-sdk-dev/core"
import { isContentTree } from "@docs-sdk-dev/core/content"
import type TypeScript from "typescript"
import { posix } from "node:path"
import { fileURLToPath } from "node:url"

type File = { text: string; revision: string; git?: Provenance["git"] }
const exportsOfInterest = [
  "default",
  "meta",
  "metadata",
  "body",
  "projection",
  "layout",
  "interactive",
  "Layout",
] as const
type PageExport = (typeof exportsOfInterest)[number]
const contentFields = new Set([
  "type",
  "schemaVersion",
  "blocks",
  "markdown",
  "include",
  "reference",
  "file",
  "dynamicBody",
  "boundTabs",
])

interface NativeInputs {
  root: string
  modules: readonly string[]
  receipts: Map<string, readonly Provenance[]>
}

export function authorModule(path: string) {
  return (
    /\.tsx?$/.test(path) &&
    !/(?:^|\/)(?:meta\.ts|[^/]+\.(?:d|config|test|spec)\.ts|[^/]+\.(?:test|spec)\.tsx)$/.test(path)
  )
}

export async function inspectPageModules(
  files: ReadonlyMap<string, File>,
  paths: readonly string[],
  strict = true,
  native?: NativeInputs,
) {
  if (!paths.length && !native?.modules.length) return new Map<string, PageModule>()
  const ts = await import("typescript")
  const result = new Map<string, PageModule>()
  const compilerOptions = { moduleResolution: ts.ModuleResolutionKind.Bundler }
  const lookup: TypeScript.ModuleResolutionHost = {
    fileExists: (path) => files.has(path),
    readFile: (path) => files.get(path)?.text,
  }
  const outside = (path: string) => path === ".." || path.startsWith("../")
  function findModule(from: string, path: string) {
    const relative = posix.relative(posix.dirname(from), path)
    const candidate = files.has(path)
      ? path
      : ts.resolveModuleName("./" + relative, from, compilerOptions, lookup).resolvedModule
          ?.resolvedFileName
    if (candidate && files.has(candidate) && !files.get(candidate)?.git) return candidate
  }
  function localImport(from: string, specifier: string): { target?: string; escaped?: boolean } {
    const name = specifier.split(/[?#]/, 1)[0]!
    if (/^\.{1,2}\//.test(name)) {
      const path = posix.normalize(posix.join(posix.dirname(from), name))
      return outside(path) ? { escaped: true } : { target: findModule(from, path) }
    }
    if (!native || (!name.startsWith("/") && !name.startsWith("file:"))) return {}
    const file = name.startsWith("file:") ? fileURLToPath(name) : name
    const path = posix.relative(native.root, file)
    if (!outside(path)) return { target: findModule(from, path) }
    // Vite also accepts project-root-relative import and asset specifiers.
    const target = name.startsWith("/") && findModule(from, name.slice(1))
    return target ? { target } : { escaped: true }
  }
  const imports = new Map<string, ReturnType<typeof discoverImports>>()
  function discoverImports(source: string) {
    if (!/\.[cm]?[jt]sx?$/.test(source)) return []
    return ts
      .preProcessFile(files.get(source)!.text, true, true)
      .importedFiles.map((reference) => ({ reference, ...localImport(source, reference.fileName) }))
  }

  function importedProvenance(path: string, verify = false) {
    const dependencies = new Set<string>([path])
    function visit(source: string) {
      let edges = imports.get(source)
      if (!edges) {
        edges = discoverImports(source)
        imports.set(source, edges)
      }
      for (const { reference, target, escaped } of edges) {
        if (escaped && verify) {
          const file = ts.createSourceFile(source, files.get(source)!.text, ts.ScriptTarget.Latest)
          const declaration = file.statements.find(
            (node) => node.pos <= reference.pos && node.end >= reference.end,
          )
          const typeOnly =
            declaration &&
            ((ts.isImportDeclaration(declaration) && declaration.importClause?.isTypeOnly) ||
              (ts.isExportDeclaration(declaration) && declaration.isTypeOnly))
          if (!typeOnly)
            throw new DocsError(
              "DOCS_SNAPSHOT_INPUT",
              "Native view imports must stay inside the captured project.",
              {
                source,
                line: file.getLineAndCharacterOfPosition(reference.pos).line + 1,
              },
            )
        }
        if (target && !dependencies.has(target)) {
          dependencies.add(target)
          visit(target)
        }
      }
    }
    visit(path)
    dependencies.delete(path)
    return [...dependencies].map((source) => ({ source, revision: files.get(source)!.revision }))
  }
  const candidates = new Set(paths)
  const descriptions = new Map<string, Omit<PageModule, "dependencies"> | undefined>()
  function inspectFile(path: string) {
    if (descriptions.has(path)) return descriptions.get(path)
    descriptions.set(path, undefined)
    const descriptor = inspect(
      ts,
      path,
      files.get(path)!.text,
      strict && candidates.has(path),
      (specifier, imported) => {
        const { target } = localImport(path, specifier)
        if (!/\.[jt]sx$/.test(target ?? specifier) || imported === "body") return false
        return imported === "default" && target ? (inspectFile(target)?.native ?? true) : true
      },
    )
    descriptions.set(path, descriptor)
    return descriptor
  }
  for (const path of paths) {
    const module = inspectFile(path)
    if (module)
      result.set(path, {
        ...module,
        dependencies: importedProvenance(path, strict && module.native),
      })
  }
  if (native)
    for (const path of new Set(native.modules)) {
      const file = files.get(path)
      if (!file || file.git) continue
      const known = result.get(path)
      const dependencies = known?.native ? known.dependencies : importedProvenance(path, true)
      native.receipts.set(path, [{ source: path, revision: file.revision }, ...dependencies])
    }
  return result
}

interface PageModule {
  code: string
  native: boolean
  customLayout: boolean
  client: boolean
  staticFields: AuthoredPageData["fields"]
  dependencies: readonly Provenance[]
  range: { start: number; end: number }
  line(field: string): number | undefined
}

function inspect(
  ts: typeof TypeScript,
  path: string,
  text: string,
  strict: boolean,
  nativeImport: (specifier: string, name?: string) => boolean,
): Omit<PageModule, "dependencies"> | undefined {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  const bindings = new Map<string, TypeScript.Node>()
  const selected = new Map<PageExport, { node: TypeScript.Node; name?: string }>()
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1
  const exported = (name: string, node: TypeScript.Node, local?: string) => {
    if (exportsOfInterest.includes(name as PageExport))
      selected.set(name as PageExport, { node, name: local })
  }
  function bind(name: TypeScript.BindingName, node: TypeScript.Node, isExport = false) {
    if (ts.isIdentifier(name)) {
      bindings.set(name.text, node)
      if (isExport) exported(name.text, node, name.text)
    } else
      for (const child of name.elements)
        if (ts.isBindingElement(child)) bind(child.name, node, isExport)
  }
  for (const node of file.statements) {
    if (ts.isExportAssignment(node) && !node.isExportEquals) exported("default", node.expression)
    if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause)
    )
      for (const entry of node.exportClause.elements)
        if (!entry.isTypeOnly)
          exported(entry.name.text, node, (entry.propertyName ?? entry.name).text)
    if (ts.isImportDeclaration(node) && node.importClause && !node.importClause.isTypeOnly) {
      const { name, namedBindings } = node.importClause
      if (name) bind(name, node)
      if (namedBindings && ts.isNamespaceImport(namedBindings)) bind(namedBindings.name, node)
      if (namedBindings && ts.isNamedImports(namedBindings))
        for (const part of namedBindings.elements) if (!part.isTypeOnly) bind(part.name, node)
    }
    if (!ts.canHaveModifiers(node)) continue
    const mods = ts.getModifiers(node)
    const isExport = mods?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword)
    if (ts.isVariableStatement(node)) {
      for (const part of node.declarationList.declarations) bind(part.name, part, isExport)
    }
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isEnumDeclaration(node)
    ) {
      const isDefault = mods?.some((mod) => mod.kind === ts.SyntaxKind.DefaultKeyword)
      if (node.name) bind(node.name, node, isExport && !isDefault)
      if (isDefault) exported("default", node, node.name?.text)
    }
  }

  const entry = selected.get("default")
  const marked =
    selected.has("meta") ||
    selected.has("metadata") ||
    selected.has("body") ||
    selected.has("projection")
  if (!entry) {
    if (strict && marked)
      throw new DocsError(
        "DOCS_PAGE_INVALID",
        "Export a default semantic body or native page component.",
        {
          source: path,
          field: "default",
          line: lineOf(selected.values().next().value!.node.getStart(file)),
        },
      )
    return
  }
  const owner = (node: TypeScript.Node, name?: string) =>
    name ? (bindings.get(name) ?? node) : node
  const visited = new Set<TypeScript.Node>()
  function view(node: TypeScript.Node, name?: string): boolean {
    if (visited.has(node)) return false
    visited.add(node)
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return true
    if (ts.isIdentifier(node)) {
      const declaration = bindings.get(node.text)
      return !!declaration && view(declaration, node.text)
    }
    if (ts.isVariableDeclaration(node)) return !!node.initializer && view(node.initializer)
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node)
    )
      return view(node.expression)
    if (
      ts.isCallExpression(node) &&
      /(?:^|\.)(?:memo|forwardRef|lazy)$/.test(node.expression.getText(file))
    )
      return true
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      const named = clause?.namedBindings
      const member =
        named &&
        ts.isNamedImports(named) &&
        named.elements.find((entry) => entry.name.text === name)
      return nativeImport(
        node.moduleSpecifier.text,
        clause?.name?.text === name
          ? "default"
          : member
            ? (member.propertyName ?? member.name).text
            : name,
      )
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      return nativeImport(node.moduleSpecifier.text, name)
    return false
  }
  const native = view(owner(entry.node, entry.name), entry.name)
  if (native && !path.endsWith(".tsx") && !marked) return
  function ordinaryLiteral(
    node: TypeScript.Node | undefined,
    seen = new Set<TypeScript.Node>(),
  ): boolean {
    if (!node || seen.has(node)) return false
    seen.add(node)
    if (ts.isVariableDeclaration(node)) return ordinaryLiteral(node.initializer, seen)
    if (ts.isIdentifier(node)) return ordinaryLiteral(bindings.get(node.text), seen)
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node)
    )
      return ordinaryLiteral(node.expression, seen)
    if (ts.isObjectLiteralExpression(node))
      return node.properties.every((property) => {
        const name = property.name
        if (!name || ts.isComputedPropertyName(name)) return false
        return (
          (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) || !contentFields.has(name.text)
        )
      })
    return (
      ts.isStringLiteralLike(node) ||
      ts.isNumericLiteral(node) ||
      ts.isBigIntLiteral(node) ||
      ts.isTemplateExpression(node) ||
      node.kind === ts.SyntaxKind.TrueKeyword ||
      node.kind === ts.SyntaxKind.FalseKeyword ||
      node.kind === ts.SyntaxKind.NullKeyword ||
      (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand))
    )
  }
  if (!marked && !native && ordinaryLiteral(owner(entry.node, entry.name))) return

  const body = selected.get("body") ?? selected.get("projection") ?? entry
  const declaration = owner(body.node, body.name)
  const range = { start: lineOf(declaration.getStart(file)), end: lineOf(declaration.getEnd()) }
  function line(field: string) {
    const meta = selected.get("meta")
    const attribute = selected.get(field as PageExport) ?? meta
    const node = attribute && owner(attribute.node, attribute.name)
    const value = node && ts.isVariableDeclaration(node) ? node.initializer : node
    const property =
      attribute === meta && value && ts.isObjectLiteralExpression(value)
        ? value.properties.find(
            (item) => item.name?.getText(file).replace(/^["']|["']$/g, "") === field,
          )
        : value
    return property && lineOf(property.getStart(file))
  }
  function literal(node: TypeScript.Node | undefined): unknown {
    if (!node) return undefined
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node)
    )
      return literal(node.expression)
    if (ts.isStringLiteralLike(node)) return node.text
    if (ts.isNumericLiteral(node)) return Number(node.text)
    if (
      ts.isPrefixUnaryExpression(node) &&
      node.operator === ts.SyntaxKind.MinusToken &&
      ts.isNumericLiteral(node.operand)
    )
      return -Number(node.operand.text)
    if (ts.isObjectLiteralExpression(node))
      return Object.fromEntries(
        node.properties.flatMap((property) => {
          if (
            !ts.isPropertyAssignment(property) ||
            !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
          )
            return []
          const value = literal(property.initializer)
          return value === undefined ? [] : [[property.name.text, value]]
        }),
      )
  }
  const meta = selected.get("meta")
  const metaDeclaration = meta && owner(meta.node, meta.name)
  const staticFields = literal(
    metaDeclaration && ts.isVariableDeclaration(metaDeclaration)
      ? metaDeclaration.initializer
      : undefined,
  ) as AuthoredPageData["fields"] | undefined
  const location = { line, range, staticFields: staticFields ?? {} }
  if (!native || !strict)
    return { code: text, native, customLayout: false, client: false, ...location }

  // Keep only the binding closure of the data exports. The native page, CSS, and unused UI imports stay in the host.
  const retained = new Set<TypeScript.Node>()
  const names = new Set<string>()
  const provide = (name: string) => {
    if (names.has(name)) return
    names.add(name)
    const declaration = bindings.get(name)
    if (declaration) retain(declaration)
  }
  function retain(node: TypeScript.Node) {
    if (retained.has(node)) return
    retained.add(node)
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
    function visit(use: TypeScript.Node) {
      if (ts.isTypeNode(use)) return
      if (ts.isIdentifier(use)) {
        const parent = use.parent
        if (
          parent &&
          (ts.isPropertyAccessExpression(parent) ||
            ts.isPropertyAssignment(parent) ||
            ts.isMethodDeclaration(parent)) &&
          parent.name === use
        )
          return
        provide(use.text)
      }
      ts.forEachChild(use, visit)
    }
    visit(node)
  }

  const declarations: string[] = []
  for (const name of exportsOfInterest) {
    if (name === "Layout" || name === "default") continue
    const target = selected.get(name)
    if (!target) continue
    if (ts.isExportDeclaration(target.node) && target.node.moduleSpecifier) {
      declarations.push(
        `export { ${target.name} as ${name} } from ${target.node.moduleSpecifier.getText(file)}`,
      )
    } else {
      provide(target.name!)
      declarations.push(`export { ${target.name} as ${name} }`)
    }
  }
  const printer = ts.createPrinter()
  const bodies = [...retained]
    .sort((left, right) => left.pos - right.pos)
    .map((node) => {
      if (ts.isVariableDeclaration(node)) {
        const list = node.parent as TypeScript.VariableDeclarationList
        const keyword =
          list.flags & ts.NodeFlags.Const ? "const" : list.flags & ts.NodeFlags.Let ? "let" : "var"
        return `${keyword} ${node.getText(file)};`
      }
      if (ts.isImportDeclaration(node)) {
        const clause = node.importClause!
        const defaultName = clause.name && names.has(clause.name.text) ? clause.name : undefined
        let members = clause.namedBindings
        if (members && ts.isNamespaceImport(members) && !names.has(members.name.text))
          members = undefined
        if (members && ts.isNamedImports(members)) {
          const needed = members.elements.filter(
            (part) => !part.isTypeOnly && names.has(part.name.text),
          )
          members = needed.length ? ts.factory.updateNamedImports(members, needed) : undefined
        }
        return printer.printNode(
          ts.EmitHint.Unspecified,
          ts.factory.updateImportDeclaration(
            node,
            node.modifiers,
            ts.factory.updateImportClause(clause, false, defaultName, members),
            node.moduleSpecifier,
            node.attributes,
          ),
          file,
        )
      }
      return node.getText(file).replace(/^export\s+(?:default\s+)?/, "")
    })
  let client = false
  for (const node of file.statements) {
    if (!ts.isExpressionStatement(node) || !ts.isStringLiteral(node.expression)) break
    if (node.expression.text === "use client") client = true
  }
  return {
    code: [...bodies, ...declarations].join("\n"),
    native,
    customLayout: selected.has("Layout"),
    client,
    ...location,
  }
}

function portable(value: unknown, ancestors = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (!value || typeof value !== "object" || ancestors.has(value)) return false
  const array = Array.isArray(value)
  if (
    !array &&
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  )
    return false
  const keys = Reflect.ownKeys(value).filter((key) => !array || key !== "length")
  if (array && keys.length !== value.length) return false
  ancestors.add(value)
  const valid = keys.every((key, index) => {
    if (typeof key !== "string" || (array && key !== String(index))) return false
    const property = Object.getOwnPropertyDescriptor(value, key)
    return !!property?.enumerable && "value" in property && portable(property.value, ancestors)
  })
  ancestors.delete(value)
  return valid
}

function contentPart(value: unknown): Content | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return
  const item = value as Record<string, unknown>
  if (typeof item.dynamicBody === "function") {
    const { dynamicBody: _build, read: _read, subscribe: _subscribe, ...data } = item
    if (portable(data)) return value as Content
  }
  const tabs = item.boundTabs
  if (
    tabs &&
    typeof tabs === "object" &&
    "bind" in tabs &&
    "items" in tabs &&
    typeof tabs.items === "function"
  ) {
    const { items: _build, ...data } = tabs
    if (portable({ ...item, boundTabs: data })) return value as Content
  }
  if (!portable(value)) return
  if (
    isContentTree(value) ||
    typeof item.markdown === "string" ||
    typeof item.file === "string" ||
    (item.include && typeof item.include === "object") ||
    (item.reference && typeof item.reference === "object") ||
    (tabs &&
      typeof tabs === "object" &&
      "bind" in tabs &&
      "items" in tabs &&
      Array.isArray(tabs.items))
  )
    return value as Content
  const single = { schemaVersion: 1 as const, blocks: [value] }
  if (isContentTree(single)) return single
}

export function pageModuleData(
  path: string,
  file: File,
  source: PageModule,
  data: Partial<Record<PageExport, unknown>>,
): AuthoredPageData {
  const invalid = (field: string, message: string): never => {
    throw new DocsError("DOCS_PAGE_INVALID", message, {
      source: path,
      field,
      line: source.line(field) ?? source.range.start,
    })
  }
  const fields = data.meta === undefined ? {} : data.meta
  if (!fields || typeof fields !== "object" || Array.isArray(fields) || !portable(fields))
    invalid("meta", "Export metadata as a portable plain object.")
  const meta = fields as Record<string, unknown>
  const body = source.native ? data.body : data.default
  let content: AuthoredPageData["content"]
  let parts: AuthoredPageData["parts"]
  if (body !== undefined) {
    const values = Array.isArray(body) ? body : [body]
    const group =
      body && typeof body === "object" && "blocks" in body
        ? body
        : { schemaVersion: 1 as const, blocks: values }
    if (portable(group) && isContentTree(group) && !("contextScope" in group)) content = group
    else {
      const normalized = values.map(contentPart)
      if (normalized.some((part) => part === undefined))
        invalid(
          source.native ? "body" : "default",
          "Export Content API blocks, an existing content composition, or a content group.",
        )
      parts = normalized as Content[]
    }
  }
  if (!source.native && !content && !parts && meta.template === undefined)
    invalid(
      "default",
      "Export Content API blocks, an existing content composition, or a content group.",
    )
  const projection = data.projection
  let markdown: string | undefined
  if (projection !== undefined) {
    if (
      !source.native ||
      !projection ||
      typeof projection !== "object" ||
      !("markdown" in projection) ||
      typeof projection.markdown !== "string" ||
      !projection.markdown.trim()
    )
      invalid("projection", "A native page projection needs non-empty Markdown.")
    else markdown = projection.markdown
    if (content || parts) invalid("projection", "Export a canonical body or a Markdown projection.")
  }
  const { layout: metaLayout, interactive: metaInteractive, ...metadata } = meta
  if (data.metadata !== undefined && metadata.metadata !== undefined)
    invalid("metadata", "Declare metadata once, either as an export or within meta.")
  const interactive =
    data.interactive !== undefined
      ? data.interactive
      : metaInteractive === undefined
        ? source.client || undefined
        : metaInteractive
  const layout =
    data.layout !== undefined
      ? data.layout
      : metaLayout === undefined
        ? source.customLayout
          ? "custom"
          : undefined
        : metaLayout
  if (interactive !== undefined && typeof interactive !== "boolean")
    invalid("interactive", "interactive must be a boolean.")
  if (
    layout !== undefined &&
    layout !== false &&
    layout !== "docs" &&
    layout !== "full" &&
    layout !== "custom"
  )
    invalid("layout", 'Use layout "docs", "full", false, or export a named Layout component.')
  if (layout === "custom" && !source.customLayout)
    invalid("layout", "Export a named Layout component.")
  if (
    !source.native &&
    (layout !== undefined || interactive !== undefined || data.body !== undefined)
  )
    invalid("default", "Layout, activation and a separate body belong to a native view.")
  const nativeView = source.native
    ? ({ module: path, layout, interactive, semantic: !!(content || parts) } as NativePageView)
    : undefined
  return {
    fields: {
      ...metadata,
      ...(data.metadata !== undefined && { metadata: data.metadata }),
    },
    content,
    parts,
    markdown,
    nativeView,
    line: source.line,
    sourceRevision: file.revision,
    provenance: [
      {
        source: path,
        revision: file.revision,
        range: source.range,
        symbol:
          source.native && body !== undefined
            ? "body"
            : markdown !== undefined
              ? "projection"
              : "default",
      },
      ...source.dependencies,
    ],
  }
}
