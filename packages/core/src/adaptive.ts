import { isSoftwarePackageName, matchesCondition, type Condition } from "@docs-sdk-dev/reader"
import satisfies from "semver/functions/satisfies.js"
import valid from "semver/functions/valid.js"
import validRange from "semver/ranges/valid.js"
import intersects from "semver/ranges/intersects.js"
import subset from "semver/ranges/subset.js"
import { packageInstallCommands } from "./package-install.js"
import { projectPreferences, type ProjectContext } from "./project-context.js"

/** One reading path. Order alternatives with equally strong evidence by editorial preference. */
export interface ProjectGuide {
  id: string
  title: string
  href: string
  description?: string
  when?: Condition
  /** Host dependencies that must satisfy the guide's ranges. */
  requires?: Readonly<Record<string, string>>
  /** Check these dependencies only if present, e.g. other packages from one release. */
  compatible?: Readonly<Record<string, string>>
  /** Exact releases to install when missing. Never obtained from user input. */
  install?: Readonly<Record<string, string>>
}

export interface ProjectVersionCheck {
  package: string
  required: string
  source: "installed" | "declared" | "unresolved" | "missing"
  observed?: string
  status: "match" | "review" | "conflict"
}

export interface ProjectReading {
  context: Record<string, string>
  status: ProjectVersionCheck["status"] | "unmatched"
  guide?: Pick<ProjectGuide, "id" | "title" | "description" | "href">
  checks: ProjectVersionCheck[]
  command?: string
}

/** List only dependencies named by guide authors. Pass this list to inferProjectContext. */
export function guidePackages(guides: readonly ProjectGuide[]): string[] {
  const names = new Set<string>()
  for (const guide of guides) {
    for (const group of [guide.requires, guide.compatible, guide.install]) {
      for (const [name, range] of Object.entries(group ?? {})) {
        if (
          !isSoftwarePackageName(name) ||
          /^[~-]/.test(name) ||
          name === "__proto__" ||
          !range.trim() ||
          !validRange(range) ||
          (group === guide.install && Object.hasOwn(guide.requires ?? {}, name)) ||
          (group === guide.install && valid(range) !== range)
        )
          throw new TypeError("Invalid guide requirement for " + name + ".")
        names.add(name)
      }
    }
  }
  return [...names]
}

type Profile = ProjectContext & { installed?: Readonly<Record<string, string>> }

function checkVersion(profile: Profile, name: string, required: string): ProjectVersionCheck {
  const installed =
    profile.installed && Object.hasOwn(profile.installed, name)
      ? profile.installed[name]
      : undefined
  const declared = Object.hasOwn(profile.dependencies, name)
    ? profile.dependencies[name]
    : undefined
  const observed = installed ?? declared
  const source = installed
    ? "installed"
    : declared
      ? "declared"
      : profile.unresolved?.includes(name)
        ? "unresolved"
        : "missing"
  let status: ProjectVersionCheck["status"] = "review"
  // No guessed lower bounds. A range that straddles a cutoff needs an installed version.
  if (observed && valid(observed)) status = satisfies(observed, required) ? "match" : "conflict"
  else if (declared && !installed && validRange(declared)) {
    if (subset(declared, required)) status = "match"
    else if (!intersects(declared, required)) status = "conflict"
  }
  return { package: name, required, source, ...(observed && { observed }), status }
}

/** Use the Reader's conditions and prefer a compatible version. Never run installation commands. */
export function adaptProject(
  profile: Profile,
  guides: readonly ProjectGuide[],
  explicit: Record<string, string> = {},
): ProjectReading {
  const context = projectPreferences(profile.context, explicit)
  guidePackages(guides)
  let result: ProjectReading = { context, status: "unmatched", checks: [] }
  for (const guide of guides) {
    if (!matchesCondition(guide.when, context)) continue
    const { id, title, href, description, requires = {}, install = {}, compatible = {} } = guide
    const checks: ProjectVersionCheck[] = []
    const packages: string[] = []
    for (const [name, range] of Object.entries({ ...compatible, ...install, ...requires })) {
      const check = checkVersion(profile, name, range)
      if (check.source !== "missing" || Object.hasOwn(requires, name)) checks.push(check)
      if (check.source === "missing" && Object.hasOwn(install, name))
        packages.push(name + "@" + install[name])
    }
    const status = checks.some((check) => check.status === "conflict")
      ? "conflict"
      : checks.some((check) => check.status === "review")
        ? "review"
        : "match"
    if (result.status === status || (result.status === "review" && status === "conflict")) continue
    const manager = context.packageManager
    const commands = packageInstallCommands(packages)
    const command =
      packages.length && status === "match" && Object.hasOwn(commands, manager)
        ? commands[manager as keyof typeof commands]
        : undefined
    result = {
      context,
      status,
      guide: { id, title, href, ...(description && { description }) },
      checks,
      ...(command && { command }),
    }
    if (status === "match") break
  }
  return result
}

/** Put public reading choices on a root-relative or HTTP(S) link. Never forward dependencies. */
export function projectGuideURL(href: string, context: Record<string, string>): string {
  const relative = href.startsWith("/") && !href.startsWith("//")
  const url = new URL(href, relative ? "https://docs.invalid" : undefined)
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (relative && (url.origin !== "https://docs.invalid" || url.pathname.startsWith("//")))
  )
    throw new Error("Supply an HTTP(S) guide URL without credentials.")
  for (const key of ["packageManager", "framework", "integration", "language", "css", "router"]) {
    const value = context[key]
    if (value === undefined) continue
    if (!/^[a-zA-Z0-9._-]{1,48}$/.test(value))
      throw new Error("Expected a public preference identifier.")
    url.searchParams.set(key === "packageManager" ? "pm" : "ctx." + key, value)
  }
  return relative ? url.pathname + url.search + url.hash : url.href
}
