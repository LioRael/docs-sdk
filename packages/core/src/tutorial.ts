import { type Document } from "./model.js"
import { brokenLinks, documentMarkdown, duplicateAnchors } from "./outputs.js"
import { pageBodyOffset, readPage } from "./pages.js"
import { createCompiler } from "./template.js"

/** A literal check against a published Markdown page or its HTML article. */
export interface TutorialCheck {
  output?: "markdown" | "html"
  contains: string
  hint?: string
}

/** Each step edits one file. Later steps may revisit a page and must preserve earlier checks. */
export interface TutorialStep {
  id: string
  title: string
  instruction: string
  file: string
  solution: string
  checks: readonly TutorialCheck[]
}

/** An ordered Markdown exercise. Change revision when replacing the exercise or starter files. */
export interface Tutorial {
  id: string
  revision: string
  title: string
  files: Readonly<Record<string, string>>
  steps: readonly TutorialStep[]
}

export interface TutorialResult {
  passed: boolean
  pages: { file: string; title: string; route: string; markdown: string; html: string }[]
  issues: { file: string; message: string }[]
  steps: { id: string; passed: boolean; missing: TutorialCheck[] }[]
}

const prefix = "content/pages/"
const identifier = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const pagePath =
  /^content\/pages\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*(?:[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*|index)\.md$/

function routeOf(file: string) {
  return (
    "/" +
    file.slice(prefix.length, -3).replace(/[^/]+$/, (name) => (name === "index" ? "" : name + "/"))
  )
}

/** Validate the file set and routes before opening an editor or creating an archive. */
export function defineTutorial<const T extends Tutorial>(tutorial: T): T {
  if (
    !identifier.test(tutorial.id) ||
    !tutorial.title.trim() ||
    !tutorial.revision.trim() ||
    !tutorial.steps.length
  )
    throw new TypeError("Supply a tutorial ID, revision, title and at least one step.")
  const routes = new Set<string>()
  for (const [file, source] of Object.entries(tutorial.files)) {
    if (!pagePath.test(file) || typeof source !== "string" || routes.has(routeOf(file)))
      throw new TypeError("Expected a distinct Markdown page under content/pages/ at " + file)
    routes.add(routeOf(file))
  }
  const ids = new Set<string>()
  for (const step of tutorial.steps) {
    if (
      !identifier.test(step.id) ||
      ids.has(step.id) ||
      !step.title.trim() ||
      !step.instruction.trim() ||
      !step.solution.trim() ||
      !Object.hasOwn(tutorial.files, step.file) ||
      !step.checks.length ||
      step.checks.some(
        (check) =>
          !check.contains.trim() ||
          (check.output !== undefined && !["markdown", "html"].includes(check.output)),
      )
    )
      throw new TypeError("Invalid tutorial step " + step.id + ". Check its page and expectations.")
    ids.add(step.id)
  }
  return tutorial
}

/** Reject extra, missing or non-text files, including paths from untrusted saved progress. */
export function isTutorialDraft(
  tutorial: Tutorial,
  files: unknown,
): files is Record<string, string> {
  return (
    typeof files === "object" &&
    files !== null &&
    !Array.isArray(files) &&
    Object.keys(tutorial.files).length === Object.keys(files).length &&
    Object.entries(files).every(
      ([file, source]) => Object.hasOwn(tutorial.files, file) && typeof source === "string",
    )
  )
}

function pageInput(file: string, source: string) {
  if (pageBodyOffset(source, file))
    throw new Error("Start the page with a heading. Frontmatter is unavailable in this exercise.")
  const page = readPage(file.slice(prefix.length), source, file)
  return page
}

/** Compile a closed set of Markdown pages in memory. No host files, plugins, scripts or requests. */
export async function checkTutorial(
  tutorial: Tutorial,
  files: Tutorial["files"] = tutorial.files,
): Promise<TutorialResult> {
  defineTutorial(tutorial)
  if (!isTutorialDraft(tutorial, files))
    throw new TypeError("Expected the tutorial's exact file set.")
  const draft = { ...files }
  const documents: Document[] = []
  const pages: TutorialResult["pages"] = []
  const issues: TutorialResult["issues"] = []
  const paths = new Map<string, string>()
  const compiler = createCompiler(async (path) => {
    if (!Object.hasOwn(draft, path)) throw new Error("The tutorial cannot read " + path)
    return { text: draft[path]!, revision: "draft" }
  })
  for (const file of Object.keys(tutorial.files)) {
    try {
      const page = await compiler.page(pageInput(file, draft[file]!))
      if (page.route !== routeOf(file) || paths.has(page.key))
        throw new Error("Use a unique page identity and the route given by the file name.")
      documents.push(page)
      paths.set(page.key, file)
      pages.push({
        file,
        title: page.title,
        route: page.route,
        markdown: documentMarkdown(page),
        html: page.sections
          .flatMap((section) => section.artifacts.map((artifact) => artifact.html))
          .join("\n"),
      })
    } catch (error) {
      issues.push({ file, message: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const link of brokenLinks(documents))
    issues.push({
      file: paths.get(link.document)!,
      message: "Missing " + link.reason + " " + link.url,
    })
  for (const duplicate of duplicateAnchors(documents))
    issues.push({
      file: paths.get(duplicate.document)!,
      message: "Duplicate anchor #" + duplicate.anchor,
    })
  const steps = tutorial.steps.map(({ id, file, checks }) => {
    const page = pages.find((page) => page.file === file)
    const missing = checks.filter(
      ({ output, contains }) => !page?.[output ?? "markdown"].includes(contains),
    )
    return { id, passed: !missing.length && !issues.some((issue) => issue.file === file), missing }
  })
  return { passed: !issues.length && steps.every((step) => step.passed), pages, issues, steps }
}

/** Return the final authored solution without changing a reader's draft. */
export function tutorialSolution(tutorial: Tutorial): Record<string, string> {
  defineTutorial(tutorial)
  const files = { ...tutorial.files }
  for (const step of tutorial.steps) files[step.file] = step.solution
  return files
}

function fence(language: string, body: string) {
  let size = 3
  for (const run of body.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const delimiter = "`".repeat(size)
  return [delimiter + language, body.replace(/\r?\n$/, ""), delimiter].join("\n")
}

/** Export a reviewed draft as a Markdown tutorial accepted by docs verify-guide. */
export function tutorialGuide(
  tutorial: Tutorial,
  files: Tutorial["files"] = tutorialSolution(tutorial),
): string {
  defineTutorial(tutorial)
  if (!isTutorialDraft(tutorial, files))
    throw new TypeError("Expected the tutorial's exact file set.")
  const blocks = ["# " + tutorial.title]
  for (const [file, body] of Object.entries(files)) {
    pageInput(file, body)
    blocks.push(fence('md title="' + file + '" docs-write', body))
  }
  blocks.push(fence("sh docs-run", "docs validate"), fence("sh docs-run", "docs build"))
  for (const step of tutorial.steps) {
    blocks.push("## " + step.title, step.instruction)
    for (const check of step.checks) {
      const route = routeOf(step.file)
      const file =
        check.output === "html" ? route.slice(1) + "index.html" : "content" + route + "index.md"
      blocks.push(fence("json docs-expect", JSON.stringify({ file, contains: check.contains })))
    }
  }
  return blocks.join("\n\n") + "\n"
}
