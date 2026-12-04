import { canonicalJson, DocsError, exampleModuleKey } from "@docs-sdk-dev/core"
import {
  ignoredInput,
  inputConfig,
  webEnvironmentInput,
} from "@docs-sdk-dev/node/internal/snapshot-inputs"
import {
  digest,
  materializeSnapshot,
  siteThemePlugins,
  toolchainState,
} from "@docs-sdk-dev/node/internal/project"
import {
  captureThemePackage,
  themePackageName,
  themePackagePrefix,
} from "@docs-sdk-dev/node/internal/theme-packages"
import type { WithWeb } from "@docs-sdk-dev/node/internal/web-adapter"
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { staticNativeHeadings } from "@docs-sdk-dev/web/content-anchors"
import { buildSite } from "./adapter.js"
import { prepareSiteAccessBundle } from "./server-renderer.js"

export const withWeb: WithWeb = async (
  root,
  snapshot,
  documents,
  callback,
  theme,
  stateRoot = root,
  access,
  persistenceModules,
) => {
  // Vite manifest keys are relative to this stage. Keep the same depth for regular and isolated builds.
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  const stage = await mkdtemp(resolve(root, ".docs-sdk/build-"))
  const output = join(stage, "public")
  try {
    const protectedInputs =
      access &&
      new Set([
        ...access.privateSources,
        ...access.privateAssets.map((path) => "public" + path),
        ...(access.privateMetadataAssets ?? []).map((path) => path.slice(1)),
      ])
    let accessBundleRevision: string | undefined
    if (protectedInputs) {
      if (!snapshot.files.has("docs.config.ts"))
        throw new DocsError(
          "DOCS_ACCESS_DELIVERY",
          "An access-aware Site needs docs.config.ts with a default export.",
        )
      const source = join(stage, "access-source")
      await mkdir(source)
      await materializeSnapshot(source, snapshot)
      const bundle = await prepareSiteAccessBundle(
        join(stage, "site-server", "auth"),
        join(source, "docs.config.ts"),
      )
      accessBundleRevision = bundle.revision
      for (const path of bundle.localInputs) protectedInputs.add(path)
    }
    function blocked(path: string) {
      return protectedInputs && (path.startsWith("protected-assets/") || protectedInputs.has(path))
    }
    function blockedError(path: string) {
      return new DocsError(
        "DOCS_ACCESS_DELIVERY",
        "A public Web module imports a protected build input.",
        { source: path },
      )
    }
    if (blocked("site/style.css")) throw blockedError("site/style.css")
    const webSnapshot = protectedInputs
      ? { ...snapshot, files: new Map([...snapshot.files].filter(([path]) => !blocked(path))) }
      : snapshot
    const declaredExamples = documents.flatMap((document) =>
      document.sections.flatMap((section) =>
        // A playground also loads the component itself, to render it with the reader's props.
        section.artifacts.flatMap((artifact) => [
          ...(artifact.example ? [artifact.example] : []),
          ...(artifact.embeddedExamples ?? []),
        ]),
      ),
    )
    const assets = declaredExamples.flatMap(
      (asset): readonly import("@docs-sdk-dev/core").ExampleModule[] => asset.variants ?? [asset],
    )
    const examples = assets
      .filter((asset) => !asset.framework && !asset.resource)
      .flatMap((asset) => [asset.source, ...(asset.controls ? [asset.controls.source] : [])])
    // Project components the pages mount on the web, by name; every page agrees on a name's module.
    const components: Record<
      string,
      {
        module: string
        packageModule?: true
        export?: string
        framework?: "react" | "vue" | "svelte"
      }
    > = Object.create(null)
    for (const document of documents)
      for (const section of document.sections)
        for (const artifact of section.artifacts)
          for (const {
            name,
            module,
            packageModule,
            export: exported,
            framework,
          } of artifact.islands ?? [])
            components[name] = {
              module,
              ...(packageModule && { packageModule }),
              ...(exported && { export: exported }),
              ...(framework && { framework }),
            }
    for (const asset of assets)
      if (asset.framework)
        components[exampleModuleKey(asset)] = {
          module: asset.controls?.source ?? asset.source,
          export: asset.controls?.export ?? asset.export,
          framework: asset.framework,
        }
    // DOCS_SDK_WEB_CACHE=off forces fresh Vite builds, for debugging the adapter itself.
    const cache =
      process.env.DOCS_SDK_WEB_CACHE === "off"
        ? undefined
        : {
            directory: resolve(stateRoot, ".docs-sdk/cache/web"),
            toolchain: digest(
              canonicalJson([
                toolchainState(snapshot.files).toolchain ?? "none",
                ...(protectedInputs ? [[...protectedInputs].sort()] : []),
              ]),
            ),
          }
    const hasFence = (language: string) =>
      documents.some((doc) =>
        doc.sections.some((section) =>
          section.artifacts.some((artifact) =>
            artifact.html.includes(`<pre><code class="language-${language}">`),
          ),
        ),
      )
    const projectRoot = await realpath(root)
    const moduleEntries = Object.values(components).flatMap((component) =>
      component.packageModule ? [component.module] : [],
    )
    const names = [
      ...new Set(
        [
          theme?.module,
          theme?.clientModule,
          ...moduleEntries,
          ...(persistenceModules ?? []).filter((entry) => !entry.startsWith("./")),
        ].flatMap((entry) => (entry ? [themePackageName(entry)] : [])),
      ),
    ]
    const packages = await Promise.all(
      names.map(async (name) => {
        const captured = await captureThemePackage(root, name)
        if (!captured)
          throw new DocsError(
            "DOCS_SITE_INVALID",
            `Install the configured Web package ${name} in this project.`,
          )
        return captured
      }),
    )
    const packageRevisions = Object.fromEntries(
      packages.map((pkg) => [themePackagePrefix + pkg.name, pkg.revision]),
    )
    const packageFiles = new Map(
      packages.flatMap((pkg) =>
        [...pkg.files].map(
          ([path, file]) => ["node_modules/" + pkg.name + "/" + path, file] as const,
        ),
      ),
    )
    const nativePages = new Map<string, boolean>()
    for (const { nativeView } of documents)
      if (nativeView)
        nativePages.set(
          nativeView.module,
          !!nativeView.interactive || nativePages.get(nativeView.module) === true,
        )
    const web = await buildSite(
      root,
      stage,
      snapshot.files.get("site/style.css")?.text,
      examples,
      cache && packages.length
        ? {
            ...cache,
            toolchain: digest(
              canonicalJson([
                cache.toolchain,
                packageRevisions,
                packages.map((pkg) => pkg.dependencies),
              ]),
            ),
          }
        : cache,
      {
        themeConfig: theme,
        themePlugins: siteThemePlugins(snapshot.files.keys()),
        components,
        persistenceModules,
        nativePages: [...nativePages].sort(([a], [b]) => a.localeCompare(b)),
        exampleSources: declaredExamples.flatMap((asset) =>
          asset.variants
            ? asset.variants
                .filter((variant) => !variant.resource)
                .flatMap((variant) => variant.files ?? [variant.source])
            : asset.resource
              ? []
              : (asset.files ?? []),
        ),
        local: {
          layout: snapshot.files.has("site/layout.tsx"),
          page: snapshot.files.has("site/render-page.ts"),
          client: snapshot.files.has("site/theme-client.ts"),
          renderers: snapshot.files.has("site/renderers.tsx"),
        },
        themePackage: theme?.module,
        themeClientPackage: theme?.clientModule,
        theme:
          !theme?.module && snapshot.files.has("site/theme.tsx") ? "site/theme.tsx" : undefined,
        async prepareSourceRoot(directory) {
          // Vite and its CSS processors use filesystem APIs for nested imports and URL assets.
          await Promise.all(packages.map((pkg) => pkg.stage(directory)))
          await materializeSnapshot(directory, webSnapshot)
        },
        moduleSource(file, phase) {
          const local = relative(projectRoot, file).split(sep).join("/")
          if (blocked(local)) {
            if (phase === "load") throw blockedError(local)
            return undefined
          }
          const packaged = packageFiles.get(local)
          if (packaged)
            return {
              get text() {
                return packaged.bytes.toString("utf8")
              },
              revision: packaged.revision,
              bytes: () => packaged.bytes,
            }
          if (local.startsWith("../") || isAbsolute(local) || local.split("/").some(ignoredInput))
            return
          const captured = snapshot.files.get(local)
          if (!captured && phase === "load") {
            if (snapshot.files.has(inputConfig))
              throw new DocsError(
                "DOCS_SNAPSHOT_INPUT",
                `Declare web module ${local} in docs.inputs.json.`,
                { source: local },
              )
            throw new DocsError(
              "DOCS_PLAN_STALE",
              `Web module ${local} is missing from the captured snapshot.`,
              { source: local },
            )
          }
          return captured
        },
        math: hasFence("math"),
        diagrams: hasFence("mermaid"),
      },
    )
    const { capturedInputs, ...build } = web
    const projectionInputs: Record<string, string | null> = Object.assign(
      Object.create(null),
      packageRevisions,
    )
    for (const [id, revision] of Object.entries(capturedInputs)) {
      const path = relative(projectRoot, id.split("?")[0]!).split(sep).join("/")
      if (
        !webEnvironmentInput(path) &&
        path &&
        path !== ".." &&
        !path.startsWith("../") &&
        !isAbsolute(path) &&
        !path.split("/").some(ignoredInput)
      )
        projectionInputs[path] = revision
    }
    for (const path of [
      "site/style.css",
      "site/theme.tsx",
      "site/layout.tsx",
      "site/render-page.ts",
      "site/renderers.tsx",
      "site/theme-client.ts",
    ])
      projectionInputs[path] = snapshot.files.get(path)?.revision ?? null
    await callback({
      ...build,
      accessBundleRevision,
      staticNativeHeadings,
      projectionInputs,
      output,
    })
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

/** Files attributed to the whole build in impact analysis. Listed whether or not they exist, since adding one matters too. */
