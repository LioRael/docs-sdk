import { execFile, fork } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { promisify } from "node:util"
import { fileURLToPath, pathToFileURL } from "node:url"
import { DocsError, exampleModuleKey, type ExampleModule } from "@docs-sdk-dev/core"
import { servePreview } from "./dev.js"
import type { Interaction } from "./guide-interactions.js"

/** The fields read from an installed package's `package.json`. */
type InstalledPackage = { version: string; bin?: string | Record<string, string> }

type Check = "types" | "build" | "render"
type Outcome = { status: "passed" | "failed" | "skipped"; detail: string }
interface Options {
  allowProjectCode: boolean
  checks: readonly Check[]
  interactions?: readonly Interaction[]
  route?: string
  context?: Readonly<Record<string, string>>
  signal?: AbortSignal
}
type ProjectRequire = ReturnType<typeof createRequire>
const exec = promisify(execFile)
const skipped = (detail: string): Outcome => ({ status: "skipped", detail })
const passed = (detail: string): Outcome => ({ status: "passed", detail })

function packageFile(require: ProjectRequire, name: string) {
  try {
    return require.resolve(name)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "MODULE_NOT_FOUND") return undefined
    throw error
  }
}

async function checkTypes(
  root: string,
  stage: string,
  project: ProjectRequire,
  example: ExampleModule,
  env: Record<string, string>,
  signal?: AbortSignal,
): Promise<Outcome> {
  if (example.resource) return skipped("Resource previews require their producing type checker.")
  const checker = example.source.endsWith(".vue")
    ? "vue-tsc"
    : example.source.endsWith(".svelte")
      ? "svelte-check"
      : "typescript"
  const metadata = packageFile(project, checker + "/package.json")
  if (!metadata) return skipped("Install " + checker + " in the project to run its type checker.")
  const manifest = JSON.parse(await readFile(metadata, "utf8")) as InstalledPackage
  const bin =
    typeof manifest.bin === "string"
      ? manifest.bin
      : manifest.bin?.[checker === "typescript" ? "tsc" : checker]
  if (!bin) throw new Error("No checker executable in " + checker)
  const executable = resolve(dirname(metadata), bin)
  env[checker] = manifest.version
  if (checker !== "typescript") {
    const typescript = packageFile(createRequire(executable), "typescript/package.json")
    if (typescript)
      env.typescript = (JSON.parse(await readFile(typescript, "utf8")) as InstalledPackage).version
  }
  const config = join(root, "tsconfig.json")
  const probe = join(stage, "verify.ts")
  const selected = [example, ...(example.controls ? [example.controls] : [])]
  const imports = selected.map((entry, i) => {
    const path = relative(stage, resolve(root, entry.source)).split(sep).join("/")
    const name = entry.export ?? "default"
    return (
      "import { " +
      (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)) +
      " as entry" +
      i +
      " } from " +
      JSON.stringify(path.startsWith(".") ? path : "./" + path) +
      "\nvoid entry" +
      i
    )
  })
  await writeFile(probe, imports.join("\n"))
  const defaults = {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    jsx: "preserve",
    jsxImportSource: example.framework === "react" ? "react" : "@solidjs/web",
    strict: true,
    skipLibCheck: true,
  }
  await writeFile(
    join(stage, "tsconfig.json"),
    JSON.stringify({
      ...(existsSync(config) && { extends: config }),
      compilerOptions: {
        ...(!existsSync(config) && defaults),
        allowJs: true,
        checkJs: true,
        allowImportingTsExtensions: true,
        noEmit: true,
        composite: false,
        incremental: false,
        emitDeclarationOnly: false,
        rootDir: root,
      },
      files: [
        probe,
        resolve(root, example.source),
        ...(example.files ?? [])
          .filter((file) => /\.[cm]?[jt]sx?$/i.test(file))
          .map((file) => resolve(root, file)),
      ],
      include: [],
      exclude: [],
    }),
  )
  try {
    const projectConfig = join(stage, "tsconfig.json")
    const args =
      checker === "svelte-check"
        ? ["--workspace", root, "--tsconfig", projectConfig, "--output", "human"]
        : ["--project", projectConfig, "--pretty", "false"]
    await exec(process.execPath, [executable, ...args], { cwd: root, signal, timeout: 60_000 })
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string }
    throw new Error(failure.stdout?.trim() || failure.stderr?.trim() || String(error))
  }
  return passed(checker + " checked the selected module, export and declared source files.")
}

async function bundle(
  root: string,
  stage: string,
  example: ExampleModule,
  env: Record<string, string>,
): Promise<Outcome> {
  if (example.resource) return skipped("Resource previews require their producing build profile.")
  const host = createRequire(import.meta.url)
  const entry = packageFile(host, "@docs-sdk-dev/site/adapter")
  if (!entry) return skipped("Install the Site adapter to build examples.")
  const adapter = createRequire(entry)
  env.vite = (adapter("vite/package.json") as InstalledPackage).version
  env.siteAdapter = (
    JSON.parse(await readFile(join(dirname(entry), "../package.json"), "utf8")) as InstalledPackage
  ).version
  const { buildSiteAssets } = await import("@docs-sdk-dev/site/adapter")
  // The normal host selects an export dynamically. A static re-export also makes a missing
  // selected export a linker error when the producer requests build verification alone.
  const selected = [example, ...(example.controls ? [example.controls] : [])]
  const modules = selected.map((entry) => entry.source)
  const probe = join(stage, "verify-export.ts")
  await writeFile(
    probe,
    selected
      .map((entry, i) => {
        const source = relative(stage, resolve(root, entry.source)).split(sep).join("/")
        return (
          "export { " +
          JSON.stringify(entry.export ?? "default") +
          " as example" +
          i +
          " } from " +
          JSON.stringify(source.startsWith(".") ? source : "./" + source)
        )
      })
      .join("\n"),
  )
  const components = example.framework
    ? {
        [exampleModuleKey(example)]: {
          module: example.controls?.source ?? example.source,
          export: example.controls?.export ?? example.export,
          framework: example.framework,
        },
      }
    : {}
  const built = await buildSiteAssets(
    root,
    stage,
    undefined,
    [...(example.framework ? [] : modules), relative(root, probe).split(sep).join("/")],
    undefined,
    { components, exampleSources: example.files ?? modules },
  )
  const script = join(stage, "public", built.assets.script)
  if (!(await readFile(script)).length) throw new Error("Site did not emit the client bundle.")
  return passed("Site compiled the selected example into its production client bundle.")
}

interface BuildRequest {
  root: string
  stage: string
  example: ExampleModule
}
interface BuildReply {
  outcome: Outcome
  environment: Record<string, string>
}

// A Vite plugin runs project code and may never settle. Keep it outside the CLI process.
if (
  process.send &&
  process.argv[2] === "--example-build-worker" &&
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  async function reply({ root, stage, example }: BuildRequest) {
    const environment: Record<string, string> = {}
    let outcome: Outcome
    try {
      outcome = await bundle(root, stage, example, environment)
    } catch (error) {
      outcome = { status: "failed", detail: error instanceof Error ? error.message : String(error) }
    }
    process.send!({ outcome, environment } satisfies BuildReply, () => process.exit(0))
  }
  process.once("message", (request: BuildRequest) => {
    void reply(request).catch((error) => {
      console.error(error)
      process.exit(1)
    })
  })
}

async function checkBuild(
  root: string,
  stage: string,
  example: ExampleModule,
  environment: Record<string, string>,
  signal?: AbortSignal,
): Promise<Outcome> {
  signal?.throwIfAborted()
  const entry = fileURLToPath(import.meta.url)
  const child = fork(entry, ["--example-build-worker"], {
    cwd: root,
    execArgv: entry.endsWith(".ts") ? ["--import", import.meta.resolve("tsx")] : [],
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  })
  let stderr = ""
  child.stderr?.setEncoding("utf8").on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-4096)
  })
  let timeout = false
  const stop = () => {
    child.kill("SIGKILL")
  }
  const timer = setTimeout(() => {
    timeout = true
    stop()
  }, 60_000)
  signal?.addEventListener("abort", stop, { once: true })
  try {
    const reply = await new Promise<BuildReply>((done, fail) => {
      let reply: BuildReply | undefined
      child.on("message", (message) => {
        reply = message as BuildReply
      })
      child.once("error", fail)
      child.once("exit", (code) => {
        if (timeout) return fail(new Error("Site build exceeded 60 seconds."))
        if (reply && code === 0) done(reply)
        else fail(new Error(stderr.trim() || "Site build worker exited without a result."))
      })
      child.send({ root, stage, example } satisfies BuildRequest)
    })
    Object.assign(environment, reply.environment)
    return reply.outcome
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener("abort", stop)
    if (child.exitCode === null && child.signalCode === null) stop()
  }
}

async function checkRender(
  root: string,
  project: ProjectRequire,
  example: ExampleModule,
  options: Options,
  env: Record<string, string>,
): Promise<Outcome> {
  if (!options.route) return skipped("Supply a published document containing this example.")
  if (
    !options.route.startsWith("/") ||
    options.route.startsWith("//") ||
    options.route.includes("\\")
  )
    throw new Error("Expected a local document route.")
  if (!packageFile(project, "playwright"))
    return skipped("Install Playwright and Chromium to verify rendering.")
  const { chromium } = project("playwright") as typeof import("playwright")
  env.playwright = (project("playwright/package.json") as InstalledPackage).version
  const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as {
    basePath?: string
  }
  const preview = await servePreview(root, { port: 0 })
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
  const cancel = () => {
    void browser?.close().catch(() => {})
  }
  try {
    try {
      browser = await chromium.launch({
        channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
        executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
        args: process.env.PLAYWRIGHT_SINGLE_PROCESS
          ? ["--single-process", "--disable-crash-reporter"]
          : [],
      })
    } catch (error) {
      if (
        /executable doesn't exist|executable doesn't exist at|distribution '.*' is not found/i.test(
          String(error),
        )
      )
        return skipped("Install the configured Chromium executable.")
      throw error
    }
    options.signal?.addEventListener("abort", cancel, { once: true })
    options.signal?.throwIfAborted()
    env.chromium = browser.version()
    const url = new URL((manifest.basePath ?? "").replace(/\/$/, "") + options.route, preview.url)
    if (url.origin !== new URL(preview.url).origin)
      throw new Error("Expected a local document route.")
    const context = options.context ?? example.context ?? {}
    for (const [key, value] of Object.entries(context))
      url.searchParams.set(key === "packageManager" ? "pm" : "ctx." + key, value)
    const page = await browser.newPage({ serviceWorkers: "block" })
    page.setDefaultTimeout(7_000)
    await page.route("**/*", (request) =>
      new URL(request.request().url()).origin === url.origin ? request.continue() : request.abort(),
    )
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text())
    })
    const response = await page.goto(url.href, { waitUntil: "domcontentloaded" })
    if (!response?.ok()) throw new Error("Document returned HTTP " + response?.status())
    let mounted = false
    try {
      const host = (
        await page.waitForFunction(
          ({ id, source, name, context, variant, island }) =>
            Array.from(
              document.querySelectorAll<HTMLElement>(
                "[data-docs-example]:not([data-docs-example-variants])",
              ),
            ).find((node) => {
              const scope = node.closest<HTMLElement>("[data-docs-example-scope]")?.dataset
                .docsExampleScope
              const fixed = scope
                ? ((JSON.parse(scope) as { values?: Record<string, string> }).values ?? {})
                : {}
              const variants = node.closest("[data-docs-example-variants]")
              const selected =
                node.dataset.docsExampleVariantContext ??
                (!variants ? (node.dataset.docsExampleContext ?? "{}") : undefined)
              if (!selected || (node.dataset.docsExampleIsland ?? "") !== island) return false
              const actual = JSON.parse(selected) as Record<string, string>
              if (
                Object.keys(actual).length !== Object.keys(variant).length ||
                !Object.entries(variant).every(([k, v]) => actual[k] === v)
              )
                return false
              return (
                node.dataset.docsExampleName === id &&
                node.dataset.docsExample === source &&
                (node.dataset.docsExampleExport ?? "default") === name &&
                Object.entries(context).every(([k, v]) => fixed[k] === undefined || fixed[k] === v)
              )
            }),
          {
            id: example.id,
            source: example.source,
            name: example.export ?? "default",
            context,
            variant: example.context ?? {},
            island: example.framework ? exampleModuleKey(example) : "",
          },
        )
      ).asElement()!
      await host.scrollIntoViewIfNeeded()
      if (
        !example.resource &&
        (!example.framework || example.controls) &&
        !(await host.evaluate((node) => node.closest("[data-docs-example-frame]") !== null)) &&
        (await page.locator("html").getAttribute("data-docs-skin")) !== "fumadocs"
      ) {
        await (await host.waitForSelector("button[aria-expanded]")).click()
      }
      await page.waitForFunction(
        ({ node, foreign }) => {
          if (foreign) {
            const root = node.querySelector("[data-docs-mounted] [data-docs-component-root]")
            return !!root && (!!root.firstElementChild || !!root.textContent?.trim())
          }
          const body = node.querySelector('.example-body[aria-busy="false"]')
          const text = body?.textContent?.trim()
          const labels = JSON.parse(
            document.head.querySelector("script[data-docs-labels]")?.textContent ?? "{}",
          ) as Record<string, string | undefined>
          return (
            !!body &&
            (!!body.firstElementChild || !!text) &&
            ![
              labels.exampleFailed ?? "Example could not load. Close and reopen to retry.",
              labels.retryExample ?? "Retry preview",
            ].includes(text ?? "")
          )
        },
        { node: host, foreign: !!example.framework || !!example.resource },
      )
      mounted = true
      if (options.interactions) {
        await host.evaluate((node) => node.setAttribute("data-docs-verify-target", ""))
        const { replayInteractions } = await import("./guide-interactions.js")
        await replayInteractions(
          page
            .locator("[data-docs-verify-target]")
            .locator(
              example.framework || example.resource
                ? "[data-docs-mounted] [data-docs-component-root]"
                : ".example-body",
            ),
          options.interactions,
          options.signal,
        )
      }
    } catch (error) {
      if (mounted) throw error
      throw new Error(
        errors.length
          ? errors.join("\n")
          : "No mounted output for " + example.id + " (" + example.source + "): " + String(error),
      )
    }
    // Other independently mounted examples can throw on this document. Only a missing
    // target render uses page-level errors to explain its own failed DOM assertion.
    return passed(
      "Chromium mounted " +
        (example.export ?? "default") +
        " from " +
        example.source +
        " at " +
        url.pathname +
        url.search +
        (options.interactions
          ? ". Passed " + options.interactions.length + " interaction steps."
          : "."),
    )
  } finally {
    options.signal?.removeEventListener("abort", cancel)
    try {
      await browser?.close()
    } finally {
      await preview.close()
    }
  }
}

export async function verifyExample(root: string, example: ExampleModule, options: Options) {
  if (options.allowProjectCode !== true)
    throw new DocsError("DOCS_PROJECT_CODE_DENIED", "Verifying examples requires --allow-execute.")
  options.signal?.throwIfAborted()
  root = await realpath(root)
  const environment: Record<string, string> = {
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
  }
  const checks: ({ kind: Check } & Outcome)[] = []
  const project = createRequire(join(root, "package.json"))
  await mkdir(join(root, ".docs-sdk"), { recursive: true })
  const stage = await mkdtemp(join(root, ".docs-sdk/verify-"))
  try {
    for (const kind of new Set(options.checks)) {
      options.signal?.throwIfAborted()
      try {
        if (!example.resource && kind !== "render") {
          for (const file of [
            example.source,
            ...(example.files ?? []),
            ...(example.controls ? [example.controls.source] : []),
          ]) {
            const local = relative(root, await realpath(resolve(root, file)))
            if (
              isAbsolute(file) ||
              local === ".." ||
              local.startsWith(".." + sep) ||
              isAbsolute(local)
            )
              throw new Error("Expected a project-relative example source: " + file)
          }
        }
        const outcome =
          kind === "types"
            ? await checkTypes(root, stage, project, example, environment, options.signal)
            : kind === "build"
              ? await checkBuild(root, stage, example, environment, options.signal)
              : await checkRender(root, project, example, options, environment)
        checks.push({ kind, ...outcome })
      } catch (error) {
        checks.push({
          kind,
          status: "failed",
          detail: error instanceof Error ? error.message : String(error),
        })
      }
      options.signal?.throwIfAborted()
    }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
  return { checks, environment }
}
