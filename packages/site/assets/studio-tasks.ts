import type {
  AutopilotReview,
  AutopilotFinding,
  AutopilotCodeChange,
  AutopilotReference,
} from "@docs-sdk-dev/node/internal/authoring"
import type { Page } from "./workbench-editor.tsx"
import { text } from "./studio-elements.tsx"

export type Edition = {
  page: Page
  index: number
  reference?: AutopilotReference
  outdated: boolean
}

export type ReviewTask = {
  item: AutopilotFinding
  page?: Page
  change?: AutopilotCodeChange
  editions: Edition[]
  confirmed: boolean
}
export type References = { references: AutopilotReference[]; outdated: number[] }
export type PageReview = {
  review: string
  editor: boolean
  position?: number
  editions: Edition[]
  change: AutopilotCodeChange
}

export function editionName(edition: Edition) {
  const locale = edition.page.identity.dimensions.locale
  if (!locale) return text("Default", "默认")
  if (locale === "zh-CN") return "简中"
  return locale.length === 2 ? locale.toUpperCase() : locale
}

export function reviewTasks(run: AutopilotReview, pages: Page[], state?: References) {
  const targets = new Map<string, Page>()
  const files = new Map<string, Page | undefined>()
  for (const page of pages) {
    targets.set(page.key, page)
    for (const [id, query] of Object.entries(page.reviewQueries ?? {}))
      targets.set(id, query ? { ...page, route: page.route + query } : page)
    // Never guess between a generated variant and an authored page.
    if (page.file) files.set(page.file, files.has(page.file) ? undefined : page)
  }
  const references = new Map(state?.references.map((entry) => [entry.finding, entry]))
  const outdated = new Set(state?.outdated)
  const grouped = new Map<string, ReviewTask>()
  const tasks: ReviewTask[] = []
  for (const [index, item] of run.findings.entries()) {
    const page =
      (item.target && targets.get(item.target)) || (item.file ? files.get(item.file) : undefined)
    const change = item.change !== undefined ? run.changes[item.change] : undefined
    const task: ReviewTask = { item, page, change, editions: [], confirmed: false }
    if (
      page &&
      page.file === item.file &&
      item.file &&
      item.kind === "reference" &&
      item.severity === "warning" &&
      change
    ) {
      const { scope, id, dimensions } = page.identity
      const { locale, ...rest } = dimensions
      // One task per exact change and logical document. Different platforms,
      // versions and unrelated guides that mention the same API stay separate.
      const key = JSON.stringify([item.change, scope, id, Object.entries(rest).sort()])
      const entry = { index, page, reference: references.get(index), outdated: outdated.has(index) }
      const other = grouped.get(key)
      if (
        other &&
        !other.editions.some((edition) => edition.page.identity.dimensions.locale === locale)
      ) {
        other.editions.push(entry)
        continue
      }
      grouped.set(key, task)
      task.editions.push(entry)
    }
    tasks.push(task)
  }
  for (const task of tasks) {
    task.confirmed =
      task.editions.length > 0 && task.editions.every((entry) => entry.reference?.confirmed)
    const preferred =
      task.editions.find((entry) => entry.page.route === location.pathname) ??
      task.editions.find((entry) => !entry.reference?.confirmed)
    if (preferred) {
      task.page = preferred.page
      task.item = run.findings[preferred.index]!
    }
  }
  return tasks
}

export function firstEdition(editions: Edition[]) {
  const available = editions.filter((entry) => entry.reference)
  const pending = available.filter((entry) => !entry.reference?.confirmed)
  const choices = pending.length ? pending : available
  return choices.find((entry) => entry.page.route === location.pathname) ?? choices[0]
}
