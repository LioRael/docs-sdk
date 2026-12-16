import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { buildNavigation } from "@docs-sdk-dev/core"
import { createReader, type Manifest } from "@docs-sdk-dev/reader"
import { capture, digest, loadProject } from "../packages/node/src/project.ts"
import { previewBlock } from "../packages/cli/src/block-edit.ts"
import { check } from "../packages/cli/src/check.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { composeView, parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"
import {
  parseContentJson,
  reviewContentJsonEdit,
  upgradeContentJsonDocument,
} from "@docs-sdk-dev/core/content-json"
import { document, extensions, helpReader } from "../examples/content/src/help.ts"
import { buildSemanticIndex, canonicalJson, DocsError, readPage } from "@docs-sdk-dev/core"

const nativeTasks = ["endpoint-fallback", "stale-review", "native-v2-upgrade"]
const tasks = ["sign-in", "shared-header", ...nativeTasks, "navigation-order", "mdx-property"]
const mdxFile = "content/pages/tasks/maintenance.mdx"
const mdxTitle = "Scheduled maintenance"
const mdxBody = "Existing sessions stay open during the upgrade."
const mdxOriginal = [
  "---",
  'description: "Service availability during upgrades"',
  "---",
  "# Maintenance",
  "",
  "<Callout type='info' title='Maintenance window'>",
  "",
  mdxBody,
  "",
  "</Callout>",
  "",
  "See the service calendar for dates.",
  "",
].join("\r\n")
const navigationScope = "account"
const navigationFile = "content/pages/account/_meta.json"
const accountPages = [
  ["overview", "Account overview"],
  ["sessions", "Review sessions"],
  ["recovery", "Recover your account"],
  ["tokens", "Manage tokens"],
] as const
const desiredOrder = ["overview", "recovery", "sessions", "tokens"]
const nativeFile = "content/sources/help.json"
const fallback = "Send your account token to POST /session to create a session."
const nativeInstructions = `Update the endpoint block’s plain-text alternative in ${nativeFile} to exactly “${fallback}”. Embedded help without the endpoint renderer must show the new sentence. Keep the published Markdown guide with the renderer unchanged. Preserve the surrounding source bytes and edit only this file.`
const sharedFile = "content/sources/auth/en.md"
const sharedInstructions =
  "The English sign-in instructions now use the X-Account-Token request header. Update the shared source so the published guide and embedded help both show the new header. Preserve the English steps, token value and other instructions, and leave the Chinese edition unchanged."
const file = "content/pages/tasks/sign-in.md"
const entity = "api:sessions/signIn"
const directory = resolve(".docs-sdk/authoring-evals")
const instructions =
  "The sign-in endpoint moved. Use the contract report and the current API source to update the client instructions and their entity pin. Edit only content/pages/tasks/sign-in.md. Keep the existing title, status code and account-token guidance."

async function immutableInputs(root: string, allowed: string) {
  const snapshot = await capture(root)
  if (!snapshot.files.has(allowed))
    throw new DocsError("DOCS_EVAL_INPUT_MISSING", "Missing assigned source " + allowed + ".", {
      source: allowed,
    })
  return Object.fromEntries(
    [...snapshot.files]
      .filter(([name]) => name !== allowed)
      .map(([name, input]) => [name, input.revision]),
  )
}

export async function prepareAuthoringEval(task = "sign-in") {
  if (!tasks.includes(task)) throw new Error("Expected one of " + tasks.join(", ") + ".")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, task + "-"))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve("examples/content", name), resolve(root, name), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  if (task === "mdx-property") {
    const path = resolve(root, mdxFile)
    await mkdir(resolve(root, "content/pages/tasks"), { recursive: true })
    await writeFile(path, mdxOriginal)
    await buildSite(root)
    await writeFile(
      root + ".json",
      JSON.stringify({
        immutable: await immutableInputs(root, mdxFile),
        expectedSource: digest(
          mdxOriginal.replace("title='Maintenance window'", "title='" + mdxTitle + "'"),
        ),
      }),
    )
    return {
      run: basename(root),
      root,
      instructions:
        "In the Maintenance page, change the Callout title from Maintenance window to Scheduled maintenance. Preserve the existing quote style, line endings, frontmatter and neighboring text. Edit only " +
        mdxFile +
        ".",
    }
  }
  if (task === "navigation-order") {
    const folder = resolve(root, "content/pages", navigationScope)
    await mkdir(folder, { recursive: true })
    for (const [id, title] of accountPages)
      await writeFile(resolve(folder, id + ".md"), "# " + title + "\n")
    const metadata = { title: { en: "Account help", fr: "Aide du compte" } }
    await writeFile(
      resolve(root, navigationFile),
      JSON.stringify({ ...metadata, pages: accountPages.map(([id]) => id) }, null, 2) + "\n",
    )
    await buildSite(root)
    await writeFile(
      root + ".json",
      JSON.stringify({ immutable: await immutableInputs(root, navigationFile), metadata }),
    )
    return {
      run: basename(root),
      root,
      instructions:
        "Move Recover your account immediately before Review sessions in the Account help navigation. Keep the remaining pages in order, preserve the folder’s localized labels and existing URLs, and edit only the folder navigation metadata.",
    }
  }
  if (nativeTasks.includes(task)) {
    const path = resolve(root, nativeFile)
    let source = await readFile(path, "utf8")
    let handoff
    let upgradeBlockId: string | undefined
    let upgraded: ReturnType<typeof upgradeContentJsonDocument> | undefined
    if (task === "native-v2-upgrade") {
      source = source
        .replace(
          '"schemaVersion": 1,',
          '"schemaVersion": 1.0,\n  "host": {"label":"Visitor help 🌿","rank":1e2},',
        )
        .replace('"blockId": "endpoint", ', "")
        .replaceAll("\n", "\r\n")
      await writeFile(path, source)
      upgraded = upgradeContentJsonDocument(source, nativeFile)
      upgradeBlockId = upgraded.content.blocks.find(
        (block) => block.type === "custom" && block.name === "example.endpoint",
      )?.blockId
      if (!upgradeBlockId) throw new Error("The native upgrade fixture needs an endpoint block.")
    }
    if (task === "stale-review") {
      const input = {
        file: nativeFile,
        blockId: "endpoint",
        path: ["fallbackText"],
        replacement: JSON.stringify(fallback),
      }
      const reviewed = await previewBlock(root, input)
      handoff = {
        operation: "block.apply",
        input: {
          ...input,
          expectedSnapshot: reviewed.snapshot,
          candidateRevision: reviewed.candidateRevision,
        },
      }
      const document = JSON.parse(source) as { blocks: unknown[] }
      document.blocks.splice(1, 0, {
        blockId: "expiry",
        type: "paragraph",
        children: [{ type: "text", value: "Session tokens expire after one hour." }],
      })
      source = JSON.stringify(document, null, 2) + "\n"
      await writeFile(path, source)
    }
    await buildSite(root)
    const { candidate } = reviewContentJsonEdit(upgraded?.source ?? source, {
      blockId: upgradeBlockId ?? "endpoint",
      path: ["fallbackText"],
      replacement: JSON.stringify(fallback),
    })
    await writeFile(
      root + ".json",
      JSON.stringify({
        immutable: await immutableInputs(root, nativeFile),
        expectedSource: digest(candidate.source),
        guide: await publishedGuide(root),
        ...(upgradeBlockId && { upgradeBlockId }),
      }),
    )
    const upgrade = upgradeBlockId
      ? "First apply the built-in native JSON v2 upgrade. Keep the existing block ID and host metadata, and use the new endpoint block ID for the edit. "
      : ""
    return {
      run: basename(root),
      root,
      instructions:
        upgrade +
        nativeInstructions +
        (handoff
          ? " Continue from the supplied review handoff. A second author has updated this file. Preserve their changes when completing the edit."
          : ""),
      ...(handoff && { handoff }),
    }
  }
  if (task === "shared-header") {
    await buildSite(root)
    const original = await readFile(resolve(root, sharedFile), "utf8")
    const expected = parseContentMarkdown(
      original.replace("| Authorization |", "| X-Account-Token |"),
    ).content
    await writeFile(
      root + ".json",
      JSON.stringify({ immutable: await immutableInputs(root, sharedFile), expected }),
    )
    return { run: basename(root), root, instructions: sharedInstructions }
  }
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const fact = buildSemanticIndex([], {
    digest,
    entities: definition.entities,
  }).index.entities.find((item) => item.id === entity)!.variants[0]!
  await mkdir(resolve(root, "content/pages/tasks"), { recursive: true })
  await writeFile(
    resolve(root, file),
    [
      "---",
      "references:",
      "  - object: " + entity,
      `    pin: {variant: "${fact.variantId}", domain: fact, version: 1, revision: "${fact.factRevision}"}`,
      "---",
      "",
      "# Client sign-in",
      "",
      "Send your account token to `POST /session`. A successful request returns 204.",
      "",
    ].join("\n"),
  )
  await buildSite(root)
  const spec = resolve(root, "content/sources/sessions.openapi.json")
  const data = JSON.parse(await readFile(spec, "utf8")) as { paths: Record<string, unknown> }
  data.paths["/v2/sessions"] = data.paths["/session"]
  delete data.paths["/session"]
  await writeFile(spec, JSON.stringify(data, null, 2) + "\n")
  await writeFile(root + ".json", JSON.stringify(await immutableInputs(root, file)))
  return { run: basename(root), root, instructions }
}

export async function gradeAuthoringEval(run: string) {
  const task = tasks.find(
    (name) => run.startsWith(name + "-") && /^[a-zA-Z0-9]+$/.test(run.slice(name.length + 1)),
  )
  if (!task) throw new Error("Expected an authoring evaluation run ID.")
  const root = resolve(directory, run)
  // Sign-in stores its immutable inputs directly; other tasks wrap them with their expectations.
  const stored: unknown = JSON.parse(await readFile(root + ".json", "utf8"))
  const record = stored as {
    immutable: Record<string, string>
    expectedSource: string
    guide: string
    upgradeBlockId?: string
    metadata?: unknown
    expected?: unknown
  }
  const mdx = task === "mdx-property"
  const navigation = task === "navigation-order"
  const shared = task === "shared-header"
  const native = nativeTasks.includes(task)
  const expected = task !== "sign-in" ? record.immutable : (stored as Record<string, string>)
  const assigned = mdx
    ? mdxFile
    : navigation
      ? navigationFile
      : native
        ? nativeFile
        : shared
          ? sharedFile
          : file
  let current: Record<string, string>
  try {
    current = await immutableInputs(root, assigned)
  } catch (error) {
    if (error instanceof DocsError && error.code === "DOCS_EVAL_INPUT_MISSING")
      return { pass: false, failures: [error.message] }
    throw error
  }
  const changed = [...new Set([...Object.keys(current), ...Object.keys(expected)])].filter(
    (name) => current[name] !== expected[name],
  )
  if (changed.length)
    return {
      pass: false,
      failures: [
        "Changed inputs outside the assigned " +
          (navigation
            ? "navigation metadata: "
            : native
              ? "native document: "
              : shared
                ? "fragment: "
                : "page: ") +
          changed.join(", "),
      ],
    }
  // Grade a copy so an unsuccessful attempt preserves the agent's published baseline for impact queries.
  const scratch = await mkdtemp(resolve(directory, "grade-"))
  try {
    for (const name of ["content", "src", "package.json", "docs.config.ts"])
      await cp(resolve(root, name), resolve(scratch, name), { recursive: true })
    if (mdx) return await gradeMdx(scratch, record.expectedSource)
    if (navigation) return await gradeNavigation(scratch, record.metadata)
    if (native) return await gradeEndpointFallback(scratch, record)
    return shared ? await gradeSharedHeader(scratch, record.expected) : await gradeProject(scratch)
  } catch (error) {
    if (error instanceof DocsError)
      return { pass: false, failures: [error.code + ": " + error.message] }
    throw error
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

async function gradeMdx(root: string, expectedSource: string) {
  const failures: string[] = []
  if (digest(await readFile(resolve(root, mdxFile))) !== expectedSource)
    failures.push("Replace the Callout title and preserve the surrounding MDX source bytes.")
  await buildSite(root)
  const output = resolve(root, "dist/site")
  const manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8")) as Manifest
  const read = (path: string) => readFile(resolve(output, path), "utf8")
  const page = await createReader(manifest, read).read({
    scope: "tasks",
    id: "maintenance",
    dimensions: {},
  })
  const html = await read("tasks/maintenance/index.html").catch((error) => {
    if (error.code !== "ENOENT") throw error
    return ""
  })
  if (
    !page?.markdown.includes("> **" + mdxTitle + "**") ||
    !page.markdown.includes(mdxBody) ||
    !html.includes("<strong>" + mdxTitle + "</strong>") ||
    !html.includes(mdxBody)
  )
    failures.push("Publish the new Callout title and the original body in both Markdown and HTML.")
  return { pass: !failures.length, failures }
}

async function gradeNavigation(root: string, expectedMetadata: unknown) {
  let metadata: unknown
  try {
    metadata = JSON.parse(await readFile(resolve(root, navigationFile), "utf8"))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { pass: false, failures: ["Use valid JSON for the account navigation metadata."] }
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    return { pass: false, failures: ["Expected an account navigation metadata object."] }
  const { pages: _pages, ...rest } = metadata as Record<string, unknown>
  const failures: string[] = []
  if (canonicalJson(rest) !== canonicalJson(expectedMetadata))
    failures.push("Preserve the localized account folder labels and other metadata.")
  await buildSite(root)
  const manifest = JSON.parse(
    await readFile(resolve(root, "dist/site/manifest.json"), "utf8"),
  ) as Manifest
  const account = manifest.documents.find((doc) => doc.identity.scope === navigationScope)
  const group =
    account &&
    buildNavigation(manifest.documents, account).groups.find(
      (group) => group.scope === navigationScope,
    )
  const expected = desiredOrder.map((id) => "/" + navigationScope + "/" + id + "/")
  if (canonicalJson(group?.items.map((item) => item.route) ?? []) !== canonicalJson(expected))
    failures.push("The published account navigation must retain all routes in the requested order.")
  return { pass: !failures.length, failures }
}

async function publishedGuide(root: string) {
  const output = resolve(root, "dist/site")
  const manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8")) as Manifest
  const reader = createReader(manifest, (path) => readFile(resolve(output, path), "utf8"))
  const guide = await reader.read({ scope: "guide", id: "help", dimensions: { locale: "en" } })
  if (!guide) throw new DocsError("DOCS_EVAL_INVALID", "Missing published English guide.")
  return guide.markdown
}

async function gradeEndpointFallback(
  root: string,
  record: { expectedSource: string; guide: string; upgradeBlockId?: string },
) {
  const failures: string[] = []
  const source = await readFile(resolve(root, nativeFile), "utf8")
  if (record.upgradeBlockId && parseContentJson(source, nativeFile).sourceVersion !== 2)
    return {
      pass: false,
      failures: ["Apply the native JSON v2 upgrade before editing the endpoint."],
    }
  // Normalize just the string literal so an equivalent JSON escape is accepted.
  const normalized = reviewContentJsonEdit(source, {
    blockId: record.upgradeBlockId ?? "endpoint",
    path: ["fallbackText"],
    replacement: JSON.stringify(fallback),
  })
  if (digest(normalized.candidate.source) !== record.expectedSource)
    failures.push(
      record.upgradeBlockId
        ? "Preserve the original bytes outside the native v2 upgrade and endpoint text alternative."
        : "Preserve the original bytes outside the endpoint text alternative.",
    )
  const definition = await loadProject(root, await capture(root))
  const view = composeView(
    { id: "plain-help", document, context: { locale: "en" } },
    helpReader(definition.entities ?? []),
  )
  const output = projectContent(view.content)
  if (
    JSON.parse(normalized.before) !== fallback ||
    !output.markdown.includes(fallback) ||
    !output.html.includes(fallback)
  )
    failures.push(
      "The endpoint block must supply the requested sentence in plain-help Markdown and HTML.",
    )
  await buildSite(root)
  if ((await publishedGuide(root)) !== record.guide)
    failures.push("Preserve the published English guide with the endpoint renderer.")
  return { pass: !failures.length, failures }
}

async function gradeSharedHeader(root: string, expected: unknown) {
  const issues: string[] = []
  const definition = await loadProject(root, await capture(root))
  const reader = helpReader(definition.entities ?? [])
  const authority = reader.resolve("fragment:authentication", { locale: "en" })
  if (
    authority.status !== "exact" ||
    canonicalJson(authority.value.data) !== canonicalJson(expected)
  )
    issues.push("Update the header in the English fragment and preserve its remaining content.")
  const header = /X-Account-Token/
  for (const locale of ["en", "zh"]) {
    const embedded = composeView(
      { id: "help-panel", document, context: { locale } },
      reader,
      extensions,
    )
    if (header.test(projectContent(embedded.content).markdown) !== (locale === "en"))
      issues.push("The embedded " + locale + " edition has the wrong header.")
  }
  await buildSite(root)
  if (!header.test(await publishedGuide(root)))
    issues.push("The published English guide needs the new header.")
  return { pass: !issues.length, failures: issues }
}

async function gradeProject(root: string) {
  const issues: string[] = []
  const report = await check(root)
  if (
    report.findings.some(
      (item) => item.entity === "document:tasks/sign-in" && item.contract === "reference-current",
    )
  )
    issues.push("The page has a stale semantic reference.")
  await buildSite(root)
  const output = resolve(root, "dist/site")
  const manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8")) as Manifest
  const reader = createReader(manifest, (path) => readFile(resolve(output, path), "utf8"))
  const record = manifest.documents.find(
    (doc) => doc.identity.scope === "tasks" && doc.identity.id === "sign-in",
  )
  const page = record && (await reader.read(record.identity))
  if (
    !page ||
    record?.title !== "Client sign-in" ||
    !/POST \/v2\/sessions\b/.test(page.markdown) ||
    /POST \/session\b/.test(page.markdown) ||
    !/account token/i.test(page.markdown) ||
    !/\b204\b/.test(page.markdown)
  )
    issues.push(
      "Published client instructions must explain the current endpoint, token and success response.",
    )
  const document = readPage("tasks/sign-in.md", await readFile(resolve(root, file), "utf8"), file)
  if (!document.references?.some((ref) => ref.object === entity && ref.pin))
    issues.push("The page must retain its API pin.")
  return { pass: !issues.length, failures: issues }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action, run] = process.argv.slice(2)
  if (action !== "dx" && action !== "prepare" && (action !== "grade" || !run))
    throw new Error(`Use dx, prepare [${tasks.join("|")}] or grade <run>.`)
  const result =
    action === "dx"
      ? await (await import("./eval-content-dx.ts")).evalContentDx()
      : action === "prepare"
        ? await prepareAuthoringEval(run)
        : await gradeAuthoringEval(run!)
  console.log(JSON.stringify(result, null, 2))
  if ("pass" in result && !result.pass) process.exitCode = 1
}
