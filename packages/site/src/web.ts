import { scopedThemeCompanion } from "@docs-sdk-dev/web/theme"
import { editSource } from "@docs-sdk-dev/core"
import { canonicalJson, DocsError, type NavigationDefinition } from "@docs-sdk-dev/core"
import {
  ignoredInput,
  inputConfig,
  webEnvironmentInput,
} from "@docs-sdk-dev/node/internal/project-inputs"
import {
  digest,
  materializeSnapshot,
  scopedThemeFile,
  snapshotFiles,
  toolchainState,
} from "@docs-sdk-dev/node/internal/project"
import {
  captureThemePackage,
  themePackageName,
  themePackagePrefix,
} from "@docs-sdk-dev/node/internal/registry"
import { hasPassiveThemeSlots, type WithWeb } from "@docs-sdk-dev/node/internal/site-build"
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises"
import { isAbsolute, join, posix, relative, resolve, sep } from "node:path"
import { staticNativeHeadings } from "@docs-sdk-dev/web/content-anchors"
import { clientFeaturesOption, type ClientFeature } from "./adapter-virtual-modules.js"
import { buildSiteAssets } from "./adapter.js"
import { webModules } from "@docs-sdk-dev/node/internal/web-build"
import { siteViteConfig } from "./vite-options.js"
import { prepareSiteAccessBundle } from "./server-renderer.js"

export function siteWeb(liveThemeStyles: boolean, editorSource: boolean): WithWeb {
  return (...args) => buildWeb(liveThemeStyles, editorSource, args)
}

export const withWeb: WithWeb = siteWeb(false, false)
export const withLiveThemeStyles: WithWeb = siteWeb(true, false)

async function buildWeb(
  liveThemeStyles: boolean,
  editorSource: boolean,
  [
    root,
    snapshot,
    documents,
    callback,
    theme,
    stateRoot = root,
    access,
    persistenceModules,
    site,
    dev,
    themeLayers,
    dimensionInputs,
  ]: Parameters<WithWeb>,
) {
  const vite = siteViteConfig(site)
  const localTheme = snapshot.files.has("site/theme.tsx") ? "site/theme.tsx" : undefined
  if (theme?.module && localTheme)
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "Import the installed theme in site/theme.tsx and extend it there, or keep site.theme.module as the only theme entry.",
      { source: localTheme, field: "site.theme.module" },
    )
  if (theme?.clientModule && snapshot.files.has("site/theme-client.ts"))
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "Use one theme client entry. Import the installed client from site/theme-client.ts to customize it.",
      { source: "site/theme-client.ts", field: "site.theme.clientModule" },
    )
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
    for (const layer of themeLayers ?? [])
      for (const input of [layer.package ? undefined : layer.server, layer.client]) {
        if (!input) continue
        if (!snapshot.files.has(input) || snapshot.files.get(input)?.git)
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "Site theme module is absent from the local capture.",
            { source: input },
          )
        if (blocked(input)) throw blockedError(input)
      }
    if (blocked("site/style.css")) throw blockedError("site/style.css")
    const webSnapshot = protectedInputs
      ? { ...snapshot, files: new Map([...snapshot.files].filter(([path]) => !blocked(path))) }
      : snapshot
    const { artifacts, components, examples, exampleSources, examplePreviews } =
      webModules(documents)
    // DOCS_SDK_WEB_CACHE=off forces fresh Vite builds, for debugging the adapter itself.
    const cache =
      vite || process.env.DOCS_SDK_WEB_CACHE === "off"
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
      artifacts.some(
        (artifact) =>
          artifact.html.includes(`<pre><code class="language-${language}">`) ||
          (artifact.html.includes("<pre data-docs-editor-source=") &&
            artifact.html.includes(`><code class="language-${language}">`)),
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
    const authorRoots = new Set(["content"])
    for (const document of documents) {
      const source = editSource(document)
      if (source?.includes("/")) authorRoots.add(source.split("/")[0]!)
    }
    const scopedThemes = new Map<string, string>()
    const framework = site?.renderer ?? "solid"
    for (const [file, source] of webSnapshot.files) {
      const theme = scopedThemeFile(file)
      if (
        !theme ||
        !authorRoots.has(file.split("/")[0]!) ||
        source.git ||
        (theme.framework && theme.framework !== framework)
      )
        continue
      if (theme.framework || !scopedThemes.has(theme.key)) scopedThemes.set(theme.key, file)
    }
    if (scopedThemes.size) {
      const owners = new Map<string, Set<string>>()
      const declarations = new Set<string>()
      function named(selection: unknown) {
        if (typeof selection === "string") declarations.add(selection)
      }
      function navigationTheme(node: NavigationDefinition) {
        if (node.kind !== "group" && node.kind !== "directory") return
        named(node.presentation?.theme)
        for (const child of node.children ?? []) if (child.kind !== "auto") navigationTheme(child)
      }
      for (const view of Object.values(site?.navigation?.views ?? {}))
        if (!("records" in view)) view.forEach(navigationTheme)
      for (const document of documents) named(document.meta?.theme)
      for (const page of snapshotFiles(snapshot)) {
        const file = page.source ?? page.path
        if (!snapshot.files.has(file) || snapshot.files.get(file)?.git) continue
        const key = scopedThemeCompanion(file)
        const paths = owners.get(key) ?? new Set<string>()
        paths.add(file)
        owners.set(key, paths)
      }
      for (const document of documents) {
        const source = editSource(document)
        if (!source) continue
        const key = scopedThemeCompanion(source)
        const paths = owners.get(key) ?? new Set<string>()
        paths.add(source)
        owners.set(key, paths)
      }
      for (const [key, file] of scopedThemes) {
        if (!key.endsWith(".theme")) continue
        const choices = owners.get(key)
        if (choices && choices.size > 1)
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "Several document files share this theme stem: " +
              [...choices].sort().join(", ") +
              ". Give the documents distinct stems.",
            { source: file, field: "theme" },
          )
        // Access-filtered builds cannot diagnose unused named themes from a public projection.
        // An imported theme can also be a private module of another project theme.
        const name = posix.basename(key, ".theme")
        if (
          !choices &&
          !declarations.has(name) &&
          !access &&
          file.startsWith("content/pages/") &&
          ![...webSnapshot.files].some(
            ([other, input]) =>
              other !== file &&
              /\.[cm]?[jt]sx?$/.test(other) &&
              (input.text.includes("/" + posix.basename(key)) ||
                input.text.includes("./" + posix.basename(key))),
          )
        )
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "This theme has no matching document file or named reference.",
            { source: file, field: "theme" },
          )
      }
    }
    const customMarkup = Boolean(
      vite ||
      theme?.clientModule ||
      themeLayers?.length ||
      nativePages.size ||
      ["site/renderers.tsx", "site/layout.tsx", "site/render-page.ts", "site/theme-client.ts"].some(
        (file) => snapshot.files.has(file),
      ),
    )
    const themeModules = [...(localTheme ? [localTheme] : []), ...scopedThemes.values()]
    const themeMarkup =
      !!theme?.module ||
      themeModules.some((file) => {
        const input = webSnapshot.files.get(file)
        return !input || !hasPassiveThemeSlots(file, input.text)
      })
    const hasExamples = artifacts.some(
      ({ example, embeddedExamples }) => example || embeddedExamples?.length,
    )
    const hasOutlineRange = documents.some(
      ({ sections }) =>
        sections.reduce(
          (length, section) =>
            length +
            Number(!!section.title) +
            section.artifacts.reduce(
              (count, artifact) =>
                count + (artifact.headings?.length ?? 0) + (artifact.outline?.length ?? 0),
              0,
            ),
          0,
        ) > 1,
    )
    const hasIslands = Object.keys(components).length > 0
    const dimensions =
      !dimensionInputs ||
      dimensionInputs.dimensionDeclarations?.length ||
      dimensionInputs.dimensions ||
      dimensionInputs.editions ||
      documents.some(({ dimensionDeclarations }) => dimensionDeclarations?.length)
    const motionInputs =
      dimensionInputs?.dimensionDeclarations?.length ||
      dimensionInputs?.dimensions ||
      dimensionInputs?.editions ||
      site?.context ||
      documents.some(
        ({ dimensionDeclarations, identity }) =>
          dimensionDeclarations?.length || Object.keys(identity.dimensions).length > 0,
      ) ||
      hasExamples ||
      artifacts.some(({ html }) => html.includes("data-docs-package-install"))
    function clientFeatures(customMarkup: boolean) {
      const features = new Set<ClientFeature>()
      if (editorSource) features.add("editorSource")
      if (
        (site?.motion !== false && (motionInputs || customMarkup)) ||
        documents.some((document) => document.presentation?.motion ?? site?.motion)
      ) {
        features.add("documentMotion")
      }
      if (
        framework === "solid"
          ? hasExamples || customMarkup
          : examples.length ||
            artifacts.some((artifact) =>
              [
                ...(artifact.embeddedExamples ?? []),
                ...(artifact.example ? [artifact.example] : []),
              ].some((example) =>
                (example.variants ?? [example]).some((variant) => !!variant.preview),
              ),
            )
      )
        features.add("examples")
      if (hasOutlineRange || hasExamples || customMarkup) features.add("outlineRange")
      if (hasIslands || customMarkup) features.add("islands")
      if (hasIslands || hasExamples || customMarkup) {
        features.add("islandPlan")
        features.add("islandPreloader")
        features.add("navigationPrefetch")
      }
      if (hasFence("mermaid")) features.add("diagrams")
      if (dimensions || access) {
        features.add("dimensions")
        features.add("dimensionControls")
        features.add("persistence")
      }
      if (dimensions || site?.context || access) features.add("contextBridge")
      if (theme?.skin === "fumadocs" || customMarkup) features.add("fumadocsToc")
      if (
        theme?.chrome?.regions?.outlineActions?.some(
          (item) => "action" in item && item.action === "copy",
        )
      )
        features.add("pageCopy")
      const markers = {
        accordions: "data-docs-accordions",
        tabs: /data-docs-(?:tabs|bound-case)/,
        externalPage: 'data-docs-widget="external-page"',
        apiRequest: 'data-docs-widget="api-request"',
        imageZoom: "data-docs-image-zoom",
        twoslash: "data-docs-twoslash",
        askAi: "data-docs-ask-ai",
        banner: "data-docs-banner-dismiss",
        pageCopy: "data-docs-copy-page",
        codeCopy: "<pre",
      } as const
      for (const [key, marker] of Object.entries(markers))
        if (
          customMarkup ||
          hasIslands ||
          hasExamples ||
          artifacts.some(
            ({ html, codeAnnotations }) =>
              (key === "twoslash" && codeAnnotations) ||
              (typeof marker === "string" ? html.includes(marker) : marker.test(html)),
          )
        )
          features.add(key as keyof typeof markers)
      return [...features].sort()
    }
    const web = await buildSiteAssets(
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
        vite,
        renderer: framework,
        dev,
        liveThemeStyles,
        protected: !!access,
        themeConfig: theme,
        themePlugins: themeLayers,
        scopedThemes: [...scopedThemes].sort(([a], [b]) => a.localeCompare(b)),
        components,
        [clientFeaturesOption]: {
          required: clientFeatures(customMarkup),
          ...(themeMarkup && !customMarkup && { withTheme: clientFeatures(true) }),
        },
        persistenceModules,
        nativePages: [...nativePages].sort(([a], [b]) => a.localeCompare(b)),
        exampleSources,
        examplePreviews,
        local: {
          layout: snapshot.files.has("site/layout.tsx"),
          page: snapshot.files.has("site/render-page.ts"),
          client: snapshot.files.has("site/theme-client.ts"),
          renderers: snapshot.files.has("site/renderers.tsx"),
        },
        themePackage: theme?.module,
        themeClientPackage: theme?.clientModule,
        theme: localTheme,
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
