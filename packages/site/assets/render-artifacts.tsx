import { resolveContext } from "@docs-sdk-dev/reader"
import {
  exampleModuleKey,
  webExampleVariants,
  type Artifact,
  type ContentScope,
  type Document,
  type ExampleModule,
  type ExampleVariant,
  type Section,
} from "@docs-sdk-dev/core"
import { renderIslandPreview } from "@docs-sdk-dev/web/island-preview"
import { checkRenderedContent } from "@docs-sdk-dev/web/content-anchors"
import { createContextBridge, type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import { renderArtifact } from "@docs-sdk-dev/solid/render"
import { renderToString } from "@solidjs/web"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"
import baseTheme from "virtual:docs-theme"
import renderMath from "virtual:docs-math"
import { defaultExamplePreview } from "./example-preview.tsx"
import { ExampleResetIcon } from "./example-reset-icon.tsx"
import { frameCodeHtml, highlightHtml } from "./highlight-html.ts"
import { insertExampleStatus, prepareExampleFrames, scrollableTables } from "./render-html.ts"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import type { resolvePageState } from "./render-page-state.ts"

export function createArtifactRenderer({
  document,
  assets,
  site,
  snapshot,
  reading,
  labels,
  lang,
  profile,
  theme,
  renderers,
  useBuiltInStyles,
  fumadocs,
  uiSdk,
}: {
  document: Document
  assets: SitePageRenderInput["assets"]
  site: SitePageRenderInput["site"]
  snapshot?: ContextSnapshot
  reading: Record<string, string>
  labels: ReturnType<typeof resolvePageState>["labels"]
  lang: string
  profile?: string
  theme: SolidDocsTheme
  renderers: Parameters<typeof renderArtifact>[2]
  useBuiltInStyles: boolean
  fumadocs: boolean
  uiSdk: boolean
}) {
  const islandPreviews = assets.script && !site.auth?.dynamic ? theme.islandPreviews : undefined
  const exampleStatus = theme.ExampleStatus
  const usesPublishedAnnotations = theme.annotateCode === baseTheme.annotateCode
  const stableExampleFrames = !!assets.script && useBuiltInStyles
  const exampleStyles = new Set<string>()
  function selectExample(
    example: ExampleModule,
    variants: readonly ExampleVariant[] | undefined,
    context: Record<string, string>,
  ) {
    if (!variants)
      return !example.context ||
        resolveContext([{ context: example.context }], context).status === "exact"
        ? example
        : undefined
    const selected = resolveContext(variants, context)
    return selected.status === "exact" ? selected.value : undefined
  }
  function renderInitialExample(
    example: ExampleModule,
    context: Record<string, string>,
    placement?: ContentScope,
  ) {
    const contract = site.context
    const grant =
      contract && Object.hasOwn(contract.grants, example.id) && contract.grants[example.id]
    if (!contract || !grant) return defaultExamplePreview(example)
    const lifetime = new AbortController()
    try {
      const { bridge } = createContextBridge(
        { ...contract, grants: { [example.id]: { ...grant, write: [] } } },
        { signal: lifetime.signal, values: snapshot?.values, requested: context },
      )
      return defaultExamplePreview(example, bridge(example.id, placement, lifetime.signal))
    } catch {
      return undefined
    } finally {
      lifetime.abort()
    }
  }
  function renderExamplePreview(
    id: string,
    example: ExampleModule,
    context: Record<string, string>,
    hasCode: boolean,
    placement?: ContentScope,
  ) {
    if (site.auth?.dynamic) return
    const definition = islandPreviews?.["example:" + id]
    const snapshot = definition && renderIslandPreview(definition, JSON.stringify(context))
    const html = definition
      ? snapshot && "html" in snapshot
        ? snapshot.html
        : undefined
      : renderInitialExample(example, context, placement)
    if (!html) return

    const resources = assets.islandResources
    const file = example.controls?.source ?? example.source
    const resource = example.framework
      ? resources?.components[exampleModuleKey(example)]
      : resources?.examples[file]
    for (const asset of resource?.files ?? [])
      if (asset.kind === "style") exampleStyles.add("/" + asset.href)
    const controls = !!example.controls?.props.length
    return (
      <div data-docs-example-prerender="" inert aria-hidden="true">
        {(hasCode || controls) && (
          <div class="playground-toolbar">
            {hasCode && (
              <div class="playground-views">
                <span class="docs-frame-tab" data-selected="">
                  {labels.examplePreview}
                </span>
                <span class="docs-frame-tab">{labels.exampleCode}</span>
              </div>
            )}
            {controls && (
              <div class="playground-editor-actions">
                <span class="playground-tool">{labels.props}</span>
                {example.controls?.trace && (
                  <span class="playground-tool">{labels.exampleTrace}</span>
                )}
                <span class="playground-tool">
                  <ExampleResetIcon />
                </span>
              </div>
            )}
          </div>
        )}
        <div class="example-body" innerHTML={html}></div>
      </div>
    )
  }
  function renderEmbeddedExamplePreview(attributes: Record<string, string>) {
    const id = attributes["data-docs-example-name"]
    const source = attributes["data-docs-example"]
    if (!id || !source) return ""
    const declared = JSON.parse(attributes["data-docs-example-context"] ?? "{}")
    const variants: ExampleVariant[] | undefined = attributes["data-docs-example-variants"]
      ? JSON.parse(attributes["data-docs-example-variants"])
      : undefined
    const context = variants ? { ...reading, ...declared } : reading
    const framework = attributes["data-docs-example-framework"] as ExampleModule["framework"]
    const example = selectExample(
      {
        id,
        source,
        framework,
        export: attributes["data-docs-example-export"],
        serverPreview: attributes["data-docs-example-server-preview"] === "off" ? false : undefined,
        context: variants ? undefined : declared,
        controls: JSON.parse(attributes["data-docs-controls"] ?? "null") ?? undefined,
        files: JSON.parse(attributes["data-docs-example-files"] ?? "null") ?? undefined,
        setup: JSON.parse(attributes["data-docs-example-setup"] ?? "null") ?? undefined,
      },
      variants,
      context,
    )
    if (!example) return ""
    return renderToString(
      () =>
        renderExamplePreview(
          id,
          example,
          context,
          !!(variants || example.files?.length || example.setup),
          JSON.parse(attributes["data-docs-example-scope"] ?? "null") ?? undefined,
        ),
      {
        noScripts: true,
      },
    )
  }
  const formatArtifact = (
    artifact: Artifact,
    section: Pick<Section, "id" | "title">,
    index: number,
  ) => {
    const body =
      renderers || islandPreviews
        ? renderArtifact(
            artifact,
            {
              document,
              section,
              source: artifact.provenance[0],
              locale: lang,
              labels,
              surface: "page",
              profile,
            },
            renderers,
            islandPreviews,
          )
        : artifact.html
    if (body !== artifact.html) checkRenderedContent(artifact, body)
    const html = highlightHtml(body, renderMath, assets.theme?.code, uiSdk, {
      annotator: assets.compileCode === false ? undefined : theme.annotateCode,
      annotations:
        usesPublishedAnnotations && body === artifact.html ? artifact.codeAnnotations : undefined,
      blocks: assets.codeBlocks?.get(body),
      source: artifact.provenance[0]?.source,
    }).replace(
      /<details name="user-content-docs-disclosure-(\d+)"/g,
      (_, group) => `<details name="docs-disclosure-${section.id}-${index}-${group}"`,
    )
    const statuses = new Map(
      exampleStatus
        ? (artifact.embeddedExamples ?? []).flatMap((example) => {
            const verifications = site.exampleVerifications?.[example.id]
            if (!verifications) return []
            const markup = renderToString(
              () => exampleStatus({ example: example.id, verifications, locale: lang, labels }),
              { noScripts: true },
            )
            return markup ? [[example.id, markup] as const] : []
          })
        : [],
    )
    const framed = uiSdk ? frameCodeHtml(html) : html
    const examples = stableExampleFrames
      ? prepareExampleFrames(framed, labels.exampleLoading, renderEmbeddedExamplePreview)
      : framed
    const placed = statuses.size ? insertExampleStatus(examples, statuses) : examples
    return scrollableTables(placed, labels.table, uiSdk)
  }
  const renderExample = (example: NonNullable<Artifact["example"]>) => {
    const frame = {
      class: fumadocs ? "doc-preview-surface" : "example",
      "data-docs-example-frame": "",
      "data-slot": fumadocs ? "docs-preview-surface" : undefined,
    }
    const host = {
      "data-docs-example-island": example.framework && exampleModuleKey(example),
      "data-docs-example-group-fallback": example.groupFallbackHtml,
      "data-docs-example-scope": example.contextScope && JSON.stringify(example.contextScope),
      "data-docs-example-variants":
        example.variants && JSON.stringify(webExampleVariants(example.variants)),
      "data-docs-example-context": JSON.stringify(example.projectionContext ?? example.context),
      "data-docs-preload": example.preload,
      "data-docs-example": example.source,
      "data-docs-example-name": example.id,
      "data-docs-example-export": example.export,
      "data-docs-example-setup": example.setup && JSON.stringify(example.setup),
      "data-docs-example-files":
        !example.variants && example.files ? JSON.stringify(example.files) : undefined,
      "data-docs-controls": example.controls ? JSON.stringify(example.controls) : undefined,
    }
    const fallback = () => fumadocs && <p>{labels.exampleNoScript}</p>
    const context = { ...reading, ...example.projectionContext, ...example.contextScope?.values }
    const selected = selectExample(example, example.variants, context)
    return stableExampleFrames ? (
      <div {...frame} data-docs-stable-example="">
        <p data-docs-example-loading="" role="status">
          {labels.exampleLoading}
        </p>
        {selected &&
          renderExamplePreview(
            example.id,
            selected,
            context,
            !!(example.variants || selected.files?.length || selected.setup),
            example.contextScope,
          )}
        <div {...host}>{fallback()}</div>
      </div>
    ) : (
      <div {...frame} {...host}>
        {fallback()}
      </div>
    )
  }
  return { formatArtifact, renderExample, exampleStyles }
}
