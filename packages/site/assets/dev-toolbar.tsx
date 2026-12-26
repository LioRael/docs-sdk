import { request } from "./workbench-request.ts"
import { text } from "./studio-elements.tsx"
import type { publishDraft } from "./studio-draft.ts"
import type { Page as StudioPage } from "./workbench-editor.tsx"
import { syncHeadingPermalinks } from "./heading-permalinks.ts"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import {
  capturePreviewReading,
  presentPreview,
  restorePreviewReading,
  type PreviewEffect,
} from "./preview-transition.ts"
import { placeSiteAppearance } from "./appearance-placement.ts"
import {
  palettes,
  type ThemeConfig,
  resolveTheme,
  themeChromeAttributes,
  themeChromeChoices,
  type SiteThemeChrome,
} from "@docs-sdk-dev/core/theme"
import { Select } from "./control-select.ts"
import { LayoutEditor } from "./layout-editor.tsx"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import { createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { render, type JSX } from "@solidjs/web"
import { bindDrag, dragThreshold } from "@ui-sdk/core"
import { Button } from "@ui-sdk/solid/button"
import {
  Dialog,
  DialogDescription,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/solid/dialog"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/solid/menu"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/solid/tooltip"
import { Toolbar, ToolbarButton } from "@ui-sdk/solid/toolbar"

type Fields = { values: Record<string, string>; editable: string[]; theme: ThemeConfig }
type Source = Fields & { file: string; source: string; revision: string; preview?: string }
type PreviewResult = Fields
type EditorView = "theme" | "configuration" | "source"
type View = EditorView | "inspection" | "studio"

export type StudioPanel = (props: {
  editing: boolean
  source?: StudioPage
  guard(check?: () => boolean): void
  edit(): Promise<void>
  close(): void
  refresh(): void
}) => JSX.Element

type StudioTools = {
  labels: Readonly<Record<string, string>>
  panel: StudioPanel
  enterEditMode: boolean
  ready?(): void
  draft: typeof publishDraft
  arranging(): boolean
  overlay(props: {
    panelOpen: boolean
    editing: boolean
    edit(): Promise<void>
    refresh(): void
    open(source?: StudioPage): void
  }): JSX.Element
  preview(props: { active: boolean }): JSX.Element
}
type Inspection = { html: string } | { error: string }
type Point = { x: number; y: number }

const storageKey = "docs-sdk:dev-toolbar"
const resumeEditorKey = "docs-sdk:resume-editor"
const defaultDock = 4
const dockNames = [
  "Top left",
  "Top center",
  "Top right",
  "Bottom left",
  "Bottom center",
  "Bottom right",
]
const themes = [
  { value: "default", label: "Islands" },
  { value: "uisdk", label: "UISDK" },
]
const defaultValues: Record<string, string> = {
  preset: "default",
  density: "comfortable",
  appearance: "system",
  header: "sidebar",
  mobileOutline: "pinned",
  footerAgentResources: "off",
  appearancePlacement: "auto",
  sections: "horizontal",
  scrollToTop: "auto",
  openAsMarkdown: "on",
  headingAnchors: "on",
  titleNavigation: "on",
  bottomNavigation: "on",
  selectorStyle: "separate",
  search: "on",
}
const themeInputs = [
  { key: "accent", label: "Brand color", color: true },
  { key: "neutral", label: "Neutral tint", color: true },
  { key: "canvas", label: "Canvas · light", color: true },
  { key: "darkCanvas", label: "Canvas · dark", color: true },
  { key: "elevated", label: "Panels · light", color: true },
  { key: "darkElevated", label: "Panels · dark", color: true },
  { key: "surface", label: "Controls · light", color: true },
  { key: "darkSurface", label: "Controls · dark", color: true },
  { key: "bodyFont", label: "Body font", color: false },
  { key: "headingFont", label: "Heading font", color: false },
  { key: "codeFont", label: "Code font", color: false },
  { key: "bodySize", label: "Body size", color: false },
  { key: "contentWidth", label: "Content width", color: false },
  { key: "sidebarWidth", label: "Sidebar width", color: false },
  { key: "gap", label: "Column gap", color: false },
  { key: "radius", label: "Panel radius", color: false },
  { key: "duration", label: "Motion duration", color: false },
] as const

function themeInputDefaults(config: ThemeConfig) {
  const { light, dark } = resolveTheme(config)
  const seed =
    config.accent ??
    (config.palette
      ? palettes[config.palette]
      : config.preset === "uisdk"
        ? light.colors.accent
        : palettes.slate)
  return {
    accent: seed,
    neutral: config.neutral ?? seed,
    canvas: light.colors.canvas,
    darkCanvas: dark.colors.canvas,
    surface: light.colors.surface,
    darkSurface: dark.colors.surface,
    elevated: light.colors.elevated,
    darkElevated: dark.colors.elevated,
    bodyFont: light.typography.body,
    headingFont: light.typography.heading,
    codeFont: light.typography.code,
    bodySize: light.typography.bodySize,
    contentWidth: light.layout.contentWidth,
    sidebarWidth: light.layout.sidebarWidth,
    gap: light.layout.columnGap,
    radius: light.shape.panelRadius,
    duration: light.motion.duration,
  }
}

const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const publishedPreset = document.documentElement.dataset.docsPreset ?? "default"
const publishedAppearance = document.documentElement.dataset.docsTheme
let previewAppearance = publishedAppearance
const publishedChrome: SiteThemeChrome = {
  search: document.documentElement.dataset.docsSearchAvailability as SiteThemeChrome["search"],
  appearance: document.documentElement.dataset
    .docsAppearancePlacement as SiteThemeChrome["appearance"],
  header: document.documentElement.dataset.docsHeader as SiteThemeChrome["header"],
  footer: document.documentElement.dataset.docsFooter as SiteThemeChrome["footer"],
  mobileFooter: document.documentElement.dataset
    .docsMobileFooter as SiteThemeChrome["mobileFooter"],
  footerAgentResources: document.documentElement.dataset
    .docsFooterAgentResources as SiteThemeChrome["footerAgentResources"],
  mobileOutline: document.documentElement.dataset
    .docsMobileOutline as SiteThemeChrome["mobileOutline"],
  sections: document.documentElement.dataset.docsSections as SiteThemeChrome["sections"],
  scrollToTop: document.documentElement.dataset.docsScrollToTop as SiteThemeChrome["scrollToTop"],
  openAsMarkdown: document.documentElement.dataset
    .docsOpenAsMarkdown as SiteThemeChrome["openAsMarkdown"],
  titleNavigation: document.documentElement.dataset
    .docsTitleNavigation as SiteThemeChrome["titleNavigation"],
  bottomNavigation: document.documentElement.dataset
    .docsBottomNavigation as SiteThemeChrome["bottomNavigation"],
  selectorStyle: document.documentElement.dataset
    .docsSelectorStyle as SiteThemeChrome["selectorStyle"],
  headingAnchors: document.documentElement.dataset
    .docsHeadingAnchors as SiteThemeChrome["headingAnchors"],
}
const publishedTitle = document.querySelector(".bar .brand")?.textContent

const choiceFields = [
  {
    key: "preset",
    group: "theme",
    label: "Active theme",
    items: themes.map(({ value, label }) => [value, label] as const),
  },
  {
    key: "density",
    group: "theme",
    label: "Density",
    items: [
      ["comfortable", "Comfortable"],
      ["compact", "Compact"],
    ],
  },
  {
    key: "palette",
    group: "theme",
    label: "Palette",
    items: Object.keys(palettes).map(
      (name) => [name, name[0]!.toUpperCase() + name.slice(1)] as const,
    ),
  },
  {
    key: "appearance",
    group: "site",
    label: "Default appearance",
    items: [
      ["system", "System"],
      ["light", "Light"],
      ["dark", "Dark"],
    ],
  },
  {
    key: "header",
    group: "desktop",
    label: "Header",
    items: [
      ["sidebar", "In sidebar"],
      ["top", "Full width"],
      ["hidden", "Hidden"],
    ],
  },
  {
    key: "sections",
    group: "desktop",
    label: "Section orientation",
    items: [
      ["horizontal", "Horizontal"],
      ["vertical", "Vertical"],
    ],
  },
  {
    key: "footer",
    group: "footer",
    label: "Desktop footer",
    items: [
      ["fixed", "Always visible"],
      ["scroll", "After scrolling"],
      ["hidden", "Hidden"],
    ],
  },
  {
    key: "mobileOutline",
    group: "mobile",
    label: "Page outline",
    items: [
      ["pinned", "Separate island"],
      ["header", "Dock after scrolling"],
    ],
  },
  {
    key: "mobileFooter",
    group: "footer",
    label: "Mobile footer",
    items: [
      ["fixed", "Always visible"],
      ["scroll", "After scrolling"],
      ["hidden", "Hidden"],
    ],
  },
  {
    key: "footerAgentResources",
    group: "footer",
    label: "Agent resources",
    items: [
      ["off", "Hidden"],
      ["on", "Show"],
    ],
  },
  {
    key: "appearancePlacement",
    group: "theme",
    label: "Appearance control",
    items: [
      ["auto", "Automatic"],
      ["outline", "Outline / mobile menu"],
      ["footer", "Footer"],
      ["header", "Header"],
      ["sidebar", "Sidebar"],
      ["hidden", "Hidden"],
    ],
  },
  {
    key: "search",
    group: "site",
    label: "Documentation search",
    items: [
      ["on", "On"],
      ["off", "Off"],
    ],
  },
  {
    key: "selectorStyle",
    group: "desktop",
    label: "Vertical selectors",
    items: [
      ["separate", "Separate"],
      ["group", "Grouped"],
    ],
  },
  {
    key: "headingAnchors",
    group: "reading",
    label: "Section permalinks",
    items: [
      ["on", "Show"],
      ["off", "Hide"],
    ],
  },
  {
    key: "openAsMarkdown",
    group: "reading",
    label: "Open as Markdown",
    items: [
      ["on", "Show"],
      ["off", "Hide"],
    ],
  },
  {
    key: "scrollToTop",
    group: "reading",
    label: "Scroll to top",
    items: [
      ["auto", "After scrolling"],
      ["on", "Always visible"],
      ["off", "Hidden"],
    ],
  },
  {
    key: "titleNavigation",
    group: "reading",
    label: "Navigation beside title",
    items: [
      ["on", "Show"],
      ["off", "Hide"],
    ],
  },
  {
    key: "bottomNavigation",
    group: "reading",
    label: "Navigation after article",
    items: [
      ["on", "Show"],
      ["off", "Hide"],
    ],
  },
] as const

type Choice = (typeof choiceFields)[number]

const configColumns = [
  [
    { id: "site", label: "Site" },
    { id: "reading", label: "Reading" },
  ],
  [
    { id: "desktop", label: "Desktop layout" },
    { id: "mobile", label: "Mobile layout" },
    { id: "footer", label: "Footer" },
  ],
] as const

function readPreferences() {
  const previewEffect: PreviewEffect = "blur"
  const defaults = { dock: defaultDock, expanded: false, pinned: false, previewEffect }
  try {
    const state: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}")
    if (!state || typeof state !== "object") return defaults
    const index = "dock" in state && typeof state.dock === "number" ? state.dock : -1
    return {
      dock: Number.isInteger(index) && index >= 0 && index < 6 ? index : defaultDock,
      expanded: "expanded" in state && state.expanded === true,
      pinned: "pinned" in state && state.pinned === true,
      previewEffect:
        "previewEffect" in state && state.previewEffect === "fade" ? "fade" : previewEffect,
    }
  } catch {
    return defaults
  }
}

function Icon(props: { name: keyof typeof iconPaths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      stroke-width={["grip", "more"].includes(props.name) ? 3.5 : 1.75}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[props.name]} />
    </svg>
  )
}

const iconPaths = {
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  theme:
    "M12 3a9 9 0 1 0 0 18h1.5a1.7 1.7 0 0 0 1.2-2.9 1.7 1.7 0 0 1 1.2-2.9H18a3 3 0 0 0 3-3c0-5-4-9.2-9-9.2ZM7.5 12h.01M10 7h.01M15 7.5h.01",
  settings: "M4 7h16M4 17h16m-11-13v6m6 4v6",
  studio:
    "M4 4.5h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1ZM3 9h18M10 9v10",
  inspect:
    "M8 4H5a1 1 0 0 0-1 1v3m12-4h3a1 1 0 0 1 1 1v3M4 16v3a1 1 0 0 0 1 1h3m12-4v3a1 1 0 0 1-1 1h-3m-4-11a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  minus: "M5 12h14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  layout: "M4 5h16v14H4zM4 9h16M9 9v10",
  top: "M4 5h16v14H4zM4 10h16",
  bottom: "M4 5h16v14H4zM4 14h16",
  pin: "M9 3h6l-1 5 3 4v2H7v-2l3-4-1-5ZM12 14v7",
  move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
  reset: "M4 11a8 8 0 1 1 1 6m-1-6V5m0 6h6",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M18 6 6 18",
}

function DevToolbar(props: { canInspect: boolean; canEditPage: boolean; studio?: StudioTools }) {
  const studio = untrack(() => props.studio)
  const [language, setLanguage] = createSignal(document.documentElement.lang)
  const label = (english: string, chinese?: string) =>
    studio ? text(english, chinese ?? studio.labels[english] ?? english, language()) : english
  const initial = readPreferences()
  const [dock, setDock] = createSignal(initial.dock)
  const [expanded, setExpanded] = createSignal(!!studio || initial.expanded || initial.pinned)
  const [pinned, setPinned] = createSignal(initial.pinned)
  const [previewEffect, setPreviewEffect] = createSignal<PreviewEffect>(
    initial.previewEffect as PreviewEffect,
  )
  const [activeTheme, setActiveTheme] = createSignal(
    document.documentElement.dataset.docsPreset ?? "default",
  )
  const [dragging, setDragging] = createSignal(false)
  const [targetDock, setTargetDock] = createSignal(initial.dock)
  const [panelPosition, setPanelPosition] = createSignal({
    left: 12,
    top: 12,
    width: 442,
    height: 480,
  })
  const [editingPage, setEditingPage] = createSignal(false)
  const [inlineControlsMounted, setInlineControlsMounted] = createSignal(false)
  const [loadingEditor, setLoadingEditor] = createSignal(false)
  const [editorError, setEditorError] = createSignal("")
  let disposePageEditor: (() => void) | undefined
  let editorPage = 0
  let toolbarDisposed = false
  let inlineMotion: Animation[] = []
  let inertInlineControls: HTMLElement[] = []
  let editHandoff = 0
  let editorHost!: HTMLDivElement
  let editorMount!: HTMLDivElement
  let editButton: HTMLButtonElement | undefined
  const dockOpen = () => expanded() || editingPage()

  function resizeDock() {
    if (!prefersReducedMotion()) frame.dataset.resizing = ""
  }

  function measureEditor() {
    const { width, height } = editorHost.getBoundingClientRect()
    frame.style.setProperty("--dev-editor-width", `${width}px`)
    frame.style.setProperty("--dev-editor-height", `${height}px`)
  }

  function resetInlineMotion() {
    for (const animation of inlineMotion) animation.cancel()
    inlineMotion = []
    for (const control of inertInlineControls) control.inert = false
    inertInlineControls = []
    document.documentElement.removeAttribute("data-docs-edit-closing")
  }

  function animateInlineControls(open: boolean) {
    const targets = document.querySelectorAll<HTMLElement>(
      ".docs-dev-layout-mount, .outline-actions .docs-dev-layout-row, [data-docs-sidebar-tools-aligned]",
    )
    // Sample the current progress before replacing an in-flight motion.
    const start = [...targets].map((node) => ({
      node,
      progress: getComputedStyle(node).getPropertyValue("--docs-dev-layout-reveal").trim() || "1",
    }))
    resetInlineMotion()
    if (!open) {
      document.documentElement.setAttribute("data-docs-edit-closing", "")
      inertInlineControls = [
        ...document.querySelectorAll<HTMLElement>(
          ".docs-dev-layout-mount, .docs-dev-layout-item-tools, .docs-dev-sidebar-trigger-slot, .docs-dev-sidebar-group-slot",
        ),
      ].filter((node) => !node.inert)
      for (const control of inertInlineControls) control.inert = true
    }

    if (prefersReducedMotion() || document.documentElement.hasAttribute("data-docs-motion-reduced"))
      return
    const end = open ? "1" : "0"
    inlineMotion = start.flatMap(({ node, progress }) => {
      if (progress === end) return []
      const clip = node.matches(".docs-dev-layout-mount") ? { clipPath: "inset(0)" } : {}
      return node.animate(
        [
          { ...clip, "--docs-dev-layout-reveal": progress },
          { ...clip, "--docs-dev-layout-reveal": end },
        ],
        {
          duration: 240 * Math.abs(Number(progress) - Number(end)),
          easing: "cubic-bezier(0.3, 0, 0.2, 1)",
          fill: "both",
        },
      )
    })
    if (open) {
      const current = inlineMotion
      void Promise.allSettled(current.map(({ finished }) => finished)).then(() => {
        if (inlineMotion === current) resetInlineMotion()
      })
    }
  }

  function showEditor(focus: boolean) {
    editHandoff++
    if (untrack(inlineControlsMounted)) animateInlineControls(true)
    setInlineControlsMounted(true)
    setView(undefined)
    frame.dataset.editHandoff = ""
    measureEditor()
    setEditingPage(true)
    queueMicrotask(() => {
      if (!focus || !untrack(editingPage) || toolbarDisposed) return
      editorHost
        .querySelector<HTMLElement>("[data-docs-finish-edit]")
        ?.focus({ preventScroll: true })
    })
  }

  function refreshEditedRoute(route: string) {
    try {
      sessionStorage.setItem(resumeEditorKey, route)
    } catch {}
    if (route === location.pathname) location.reload()
    else location.assign(route)
  }

  function leaveEditMode() {
    const ending = disposePageEditor
    const handoff = ++editHandoff
    animateInlineControls(false)
    setEditingPage(false)
    queueMicrotask(() => {
      if (toolbarDisposed || editHandoff !== handoff || disposePageEditor !== ending) return
      const control = untrack(expanded) ? editButton : launcher
      control?.focus({ preventScroll: true })
      // Keep the outgoing controls painted for the crossfade. They are already inert.
      const finish = () => {
        if (editHandoff !== handoff || disposePageEditor !== ending || untrack(editingPage)) return
        setInlineControlsMounted(false)
        disposePageEditor = undefined
        ending?.()
        delete frame.dataset.editHandoff
        queueMicrotask(() => {
          if (editHandoff === handoff) resetInlineMotion()
        })
      }
      const motion = [...editorHost.getAnimations(), ...frame.getAnimations(), ...inlineMotion]
      void Promise.allSettled(motion.map(({ finished }) => finished)).then(finish)
    })
  }
  async function editPage(focus = true) {
    if ((editingPage() && disposePageEditor) || loadingEditor() || !canLeaveStudio()) return
    if (disposePageEditor) {
      showEditor(focus)
      return
    }
    setEditorError("")
    setLoadingEditor(true)
    const locationAtLaunch = location.href
    const initialPage = editorPage
    let style = document.querySelector<HTMLLinkElement>("link[data-docs-dev-editor]")
    try {
      const url = "/__docs/workbench/editor.js"
      const stylesheet = style
        ? Promise.resolve()
        : new Promise<void>((resolve, reject) => {
            style = document.createElement("link")
            style.rel = "stylesheet"
            style.href = "/__docs/workbench/editor.css"
            style.dataset.docsDevEditor = ""
            style.onload = () => resolve()
            style.onerror = () =>
              reject(new Error(label("Could not load the editor styles.", "无法加载编辑器样式。")))
            document.head.append(style)
          })
      const [editor] = await Promise.all([
        import(/* @vite-ignore */ url) as Promise<{
          openPageEditor(
            send: typeof request,
            close: () => void,
            host: HTMLElement,
            refreshSidebar: (route: string) => void,
            ready: () => void,
            studio?: { text: typeof text; draft: StudioTools["draft"] },
          ): (() => void) | undefined
        }>,
        stylesheet,
      ])
      if (!editorHost || (!studio && location.href !== locationAtLaunch)) return
      // Keep a single loader across rapid page changes. Disposing a pending
      // editor settles its ready promise, even if its source is still in flight.
      while (!toolbarDisposed) {
        const page = editorPage
        let ready!: () => void
        const settled = new Promise<void>((resolve) => {
          ready = resolve
        })
        disposePageEditor = editor.openPageEditor(
          request,
          leaveEditMode,
          editorMount,
          refreshEditedRoute,
          ready,
          studio ? { text, draft: studio.draft } : undefined,
        )
        if (!disposePageEditor) return
        await settled
        if (editorPage !== page) continue
        if (toolbarDisposed || !disposePageEditor) return
        if (!studio && location.href !== locationAtLaunch) {
          disposePageEditor()
          disposePageEditor = undefined
          return
        }
        showEditor(focus && page === initialPage)
        return
      }
    } catch (cause) {
      style?.remove()
      if (!toolbarDisposed) {
        setEditorError(
          cause instanceof Error
            ? cause.message
            : label("Could not load the editor.", "无法加载编辑器。"),
        )
      }
    } finally {
      if (!toolbarDisposed) {
        setLoadingEditor(false)
        if (!disposePageEditor) setEditingPage(false)
      }
    }
  }
  const [view, setView] = createSignal<View>()
  const [inspection, setInspection] = createSignal<Inspection>()
  const [source, setSource] = createSignal<Source>()
  const [fields, setFields] = createSignal<Fields>()
  const [draft, setDraft] = createSignal("")
  const [siteEdits, setSiteEdits] = createSignal<Record<string, string>>({})
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal("")
  const [notice, setNotice] = createSignal<"" | "building" | "saved" | "exported">("")
  const noticeText = () =>
    ({
      "": "",
      building: label(
        "Saved. Docs is rebuilding on this port.",
        "已保存。正在重新构建站点，端口保持不变。",
      ),
      saved: label("Saved.", "已保存。"),
      exported: label("Exported docs.config.ts.", "已导出 docs.config.ts。"),
    })[notice()]
  const dirty = () =>
    source() !== undefined && (source()?.source !== draft() || Object.keys(siteEdits()).length > 0)
  let previewSwitching = false
  let previewVersion = 0
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let previewRequest: Promise<void> | undefined
  const [inputDefaults, setInputDefaults] = createSignal(themeInputDefaults({}))
  let frame!: HTMLDivElement
  let docking!: HTMLDivElement
  let expandedPanel!: HTMLDivElement
  let launcher: HTMLButtonElement | undefined
  let themeButton: HTMLButtonElement | undefined
  let returnFocus: HTMLElement | undefined
  let inspectionRequest: AbortController | undefined
  let stopDrag: (() => void) | undefined
  let draggedLauncher = false
  let disposeDock: (() => void) | undefined
  function positionInspector(
    index: number,
    anchor: Point,
    layout: ReturnType<typeof dockLayout>,
    activeView: View | undefined,
  ) {
    const gap = 10
    const inset = 14
    const settings = activeView === "configuration" || activeView === "source"
    // A centred dock leaves the reading column free for outside presses and typing.
    const body =
      activeView === "studio" && layout.width >= 760
        ? document.querySelector("#main .prose")?.getBoundingClientRect()
        : undefined
    const column = index % 3
    const start = body ? body.left - layout.left : 0
    const end = body ? layout.left + layout.width - body.right : 0
    const onLeft =
      column === 0 ||
      (column === 1 &&
        (start > end + 8 || (Math.abs(start - end) <= 8 && document.documentElement.dir === "rtl")))
    const room = onLeft ? start : end
    const width = Math.min(
      settings
        ? 640
        : activeView === "studio"
          ? body
            ? Math.max(344, Math.min(452, room - inset - gap))
            : 452
          : 442,
      layout.width - 2 * inset,
    )
    const top = index < 3 ? anchor.y + layout.h + gap : anchor.y - gap
    const available =
      index < 3 ? layout.top + layout.height - inset - top : top - layout.top - inset
    let desired = anchor.x + (column * (layout.w - width)) / 2
    if (activeView === "studio" && column === 1 && layout.width >= 760) {
      desired = onLeft
        ? (body?.left ?? layout.left) - width - gap
        : (body?.right ?? layout.left + layout.width) + gap
    }
    const left = Math.max(
      layout.left + inset,
      Math.min(desired, layout.left + layout.width - width - inset),
    )
    setPanelPosition({
      left,
      top,
      width,
      height: Math.max(
        0,
        Math.min(
          available,
          settings
            ? Math.min(510, layout.height * 0.73)
            : activeView === "studio"
              ? 498
              : available,
        ),
      ),
    })
  }

  function dockLayout() {
    const viewport = window.visualViewport
    const zoomed = (viewport?.scale ?? 1) > 1
    const left = zoomed ? (viewport?.offsetLeft ?? 0) : 0
    const top = zoomed ? (viewport?.offsetTop ?? 0) : 0
    const width = zoomed ? viewport!.width : window.innerWidth
    const height = zoomed
      ? viewport!.height
      : Math.min(viewport?.height ?? window.innerHeight, window.innerHeight)
    const edge = width > 760 ? 24 : 12
    frame.style.setProperty("--dev-dock-available", `${Math.max(44, width - 2 * edge)}px`)
    const { width: w, height: h } = frame.getBoundingClientRect()
    const columns = [left + edge, left + (width - w) / 2, left + width - w - edge]
    const bottom = top + height
    const footer = document.querySelector<HTMLElement>("body > .site-footer")
    const bounds = footer?.getBoundingClientRect()
    const footerVisible =
      !footer?.inert && bounds && bounds.height >= 44 && bounds.bottom <= bottom + 1
    const bottomRow = footerVisible ? bounds.top + (bounds.height + 44) / 2 - h : bottom - h - edge
    const bottomColumns = [...columns]
    const appearance = footer?.querySelector("[data-slot=select-trigger]")?.getBoundingClientRect()
    if (footerVisible && appearance?.width && bottomColumns[2]! + w > appearance.left) {
      bottomColumns[2] = Math.max(left + edge, appearance.left - w - 8)
    }
    docking.style.setProperty("--dev-footer-inset", `${bottom - h - edge - bottomRow}px`)
    const rows = [top + edge, bottomRow]
    return {
      points: rows.flatMap((y, row) => (row ? bottomColumns : columns).map((x) => ({ x, y }))),
      left,
      top,
      width,
      height,
      w,
      h,
    }
  }
  function move(point: Point, width: number, index: number) {
    const anchor = (index % 3) / 2
    const bottom = index >= 3
    const y = point.y + (bottom ? frame.offsetHeight : 0)
    frame.style.translate = `${-anchor * 100}% ${bottom ? "-100%" : "0px"}`
    frame.style.transform = `translate3d(${point.x + width * anchor}px,${y}px,0)`
  }
  function place() {
    placeFor(view())
  }
  function placeFor(activeView: View | undefined) {
    if (
      dragging() ||
      previewSwitching ||
      document.documentElement.hasAttribute("data-docs-preview-transition")
    )
      return
    placeAt(dock(), dockLayout(), activeView)
  }
  function placeAt(index: number, layout = dockLayout(), activeView = view()) {
    const anchor = layout.points[index]!
    move(anchor, layout.w, index)
    positionInspector(index, anchor, layout, activeView)
  }
  function remember(index: number, open: boolean, effect = previewEffect(), pin = pinned()) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          dock: index,
          expanded: open,
          pinned: pin,
          previewEffect: effect,
        }),
      )
    } catch {
      /* The position still works for this page. */
    }
  }
  function snap(index: number) {
    const layout = dockLayout()
    const destination = layout.points[index]!
    const box = frame.getBoundingClientRect()
    delete frame.dataset.snapping
    if (!prefersReducedMotion() && Math.hypot(destination.x - box.x, destination.y - box.y) > 0.5) {
      // Change the anchor without moving the painted box before starting the snap.
      move(box, box.width, index)
      frame.getBoundingClientRect()
      frame.dataset.snapping = ""
    }
    setDock(index)
    remember(index, expanded())
    placeAt(index, layout)
  }
  function startDrag(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return
    stopDrag?.()
    draggedLauncher = false
    const fromLauncher = event.currentTarget === launcher
    const fromDock = dock()
    let started = false
    const box = frame.getBoundingClientRect()
    const offset = { x: event.clientX - box.x, y: event.clientY - box.y }
    function destination(pointer: Point) {
      const layout = dockLayout()
      const edge = Math.min(64, layout.width / 5)
      const row = pointer.y < layout.top + layout.height / 2 ? 0 : 3
      if (layout.w > layout.width * 0.65) {
        const column =
          Math.abs(pointer.x - event.clientX) < 20
            ? fromDock % 3
            : Math.max(0, Math.min(2, Math.floor(((pointer.x - layout.left) * 3) / layout.width)))
        return { index: row + column, layout }
      }
      if (pointer.x < layout.left + edge) return { index: row, layout }
      if (pointer.x > layout.left + layout.width - edge) return { index: row + 2, layout }

      const x = pointer.x - offset.x
      const left = (layout.points[0]!.x + layout.points[1]!.x) / 2
      const right = (layout.points[1]!.x + layout.points[2]!.x) / 2
      return { index: row + (x < left ? 0 : x > right ? 2 : 1), layout }
    }
    stopDrag = bindDrag(event.currentTarget as HTMLElement, event, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => {
        started = true
        draggedLauncher = fromLauncher
        setDragging(true)
        delete frame.dataset.snapping
        frame.dataset.dragging = ""
      },
      onMove: (pointer) => {
        const { index, layout } = destination(pointer)
        const x = Math.max(
          layout.left,
          Math.min(pointer.x - offset.x, layout.left + layout.width - layout.w),
        )
        const y = Math.max(
          layout.top,
          Math.min(pointer.y - offset.y, layout.top + layout.height - layout.h),
        )
        move({ x, y }, layout.w, fromDock)
        setTargetDock(index)
      },
      onEnd: (end, canceled) => {
        if (!started) return
        setDragging(false)
        delete frame.dataset.dragging
        const index = canceled ? dock() : destination({ x: end.clientX, y: end.clientY }).index
        snap(index)
      },
    })
  }
  function moveByKey(event: KeyboardEvent) {
    const index = dock()
    const column = index % 3
    const row = index >= 3 ? 1 : 0
    const next = {
      ArrowLeft: row * 3 + Math.max(0, column - 1),
      ArrowRight: row * 3 + Math.min(2, column + 1),
      ArrowUp: column,
      ArrowDown: 3 + column,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    snap(next)
  }
  function toggle() {
    if (!canLeaveStudio()) return
    const next = pinned() || !expanded()
    resizeDock()
    setExpanded(next)
    remember(dock(), next)
    requestAnimationFrame(() => (next ? themeButton : launcher)?.focus({ preventScroll: true }))
  }

  function observeDock() {
    const resize = new ResizeObserver(place)
    resize.observe(frame)
    resize.observe(document.body)
    const footer = document.querySelector("body > .site-footer")
    if (footer) resize.observe(footer)
    let scrollFrame = 0
    function onScroll() {
      if (scrollFrame) return
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        place()
      })
    }
    function measureExpanded() {
      const { width, height } = expandedPanel.getBoundingClientRect()
      frame.style.setProperty("--dev-expanded-width", `${width}px`)
      frame.style.setProperty("--dev-expanded-height", `${height}px`)
    }
    // Both measured children set the size of the observed dock. A synchronous
    // parent resize in a child notification can leave the dock undelivered.
    let measureFrame = 0
    const measure = new ResizeObserver(() => {
      if (measureFrame) return
      measureFrame = requestAnimationFrame(() => {
        measureFrame = 0
        measureExpanded()
        measureEditor()
      })
    })
    window.addEventListener("resize", place)
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("docs:preview-settled", place)
    window.visualViewport?.addEventListener("resize", place)
    window.visualViewport?.addEventListener("scroll", place)
    window.addEventListener("docs:dev-build", buildStatus)
    measureExpanded()
    measure.observe(expandedPanel)
    measure.observe(editorHost)
    untrack(place)
    return () => {
      resize.disconnect()
      measure.disconnect()
      cancelAnimationFrame(measureFrame)
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(scrollFrame)
      window.removeEventListener("docs:preview-settled", place)
      window.visualViewport?.removeEventListener("resize", place)
      window.visualViewport?.removeEventListener("scroll", place)
      window.removeEventListener("docs:dev-build", buildStatus)
    }
  }
  let studioGuard: (() => boolean) | undefined
  function canLeaveStudio() {
    return view() !== "studio" || !studioGuard || studioGuard()
  }
  function closeStudio() {
    if (view() === "studio") setView(undefined)
  }
  let studioSource: StudioPage | undefined
  function openStudio(trigger: HTMLElement, source?: StudioPage) {
    if (view() === "studio") {
      if (canLeaveStudio()) closeStudio()
      return
    }
    studioSource = source
    returnFocus = trigger
    setView("studio")
    placeFor("studio")
  }
  function beforeStudioWrite(event: Event) {
    if (dirty() || busy() || loadingEditor()) event.preventDefault()
  }
  function releasePage() {
    if (studio) editorPage++
    if (!disposePageEditor) return
    // A normal DevTools exit may still be crossfading. Finish that handoff
    // now, while every sidebar portal still belongs to its original host.
    editHandoff++
    resetInlineMotion()
    if (!editingPage()) delete frame.dataset.editHandoff
    disposePageEditor()
    disposePageEditor = undefined
    setInlineControlsMounted(false)
  }
  function followPage() {
    setLanguage(document.documentElement.lang)
    if (editingPage() && !loadingEditor()) void editPage(false)
  }
  window.addEventListener("docs:before-page-commit", releasePage)
  if (studio) {
    window.addEventListener("docs:before-layout-write", beforeStudioWrite)
    window.addEventListener("docs:page-change", followPage)
  }
  let disposed = false
  queueMicrotask(() =>
    untrack(() => {
      if (disposed) return
      if (frame && expandedPanel) disposeDock = observeDock()
      if (!props.canEditPage) return studio?.ready?.()
      let route: string | null = null
      try {
        route = sessionStorage.getItem(resumeEditorKey)
        sessionStorage.removeItem(resumeEditorKey)
      } catch {}
      if (route === location.pathname || studio?.enterEditMode) {
        const page = editorPage
        void editPage(!studio).then(() => {
          if (!toolbarDisposed && page === editorPage) studio?.ready?.()
        })
      } else studio?.ready?.()
    }),
  )
  onCleanup(() => {
    window.removeEventListener("docs:before-page-commit", releasePage)
    window.removeEventListener("docs:before-layout-write", beforeStudioWrite)
    window.removeEventListener("docs:page-change", followPage)
    toolbarDisposed = true
    resetInlineMotion()
    disposePageEditor?.()
    disposePageEditor = undefined
    disposed = true
    inspectionRequest?.abort()
    clearTimeout(previewTimer)
    stopDrag?.()
    disposeDock?.()
  })

  function buildStatus(event: Event) {
    if (notice() !== "building" && notice() !== "saved") return
    const build = (event as CustomEvent<{ type: string; message?: string }>).detail
    if (build.type === "built") {
      setNotice("saved")
    } else if (build.type === "failed") {
      setNotice("")
      setError(build.message ?? label("The preview build failed.", "预览构建失败。"))
    }
  }

  async function run(action: () => Promise<void>) {
    if (busy()) return
    setBusy(true)
    setError("")
    setNotice("")
    clearTimeout(previewTimer)
    try {
      await previewRequest
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }
  async function reload() {
    const latest = await request<Source>("config", {})
    setSource(latest)
    setDraft(latest.preview ?? latest.source)
    setSiteEdits({})
    const current = latest.preview
      ? await request<Fields>("config-fields", { source: latest.preview })
      : latest
    setFields(current)
    if (themes.some((item) => item.value === (current.theme.preset ?? "default")))
      setInputDefaults(themeInputDefaults(current.theme))
  }
  async function openInspection(trigger: HTMLElement) {
    if (!canLeaveStudio()) return
    returnFocus = trigger
    setView("inspection")
    placeFor("inspection")
    setInspection(undefined)
    inspectionRequest?.abort()
    const controller = new AbortController()
    inspectionRequest = controller
    const { signal } = controller
    const query = new URLSearchParams({
      format: "panel",
      route: location.pathname + location.search,
    })
    try {
      const response = await fetch("/__docs/inspect?" + query, { signal, redirect: "error" })
      if (response.status === 404)
        throw new Error(
          label("This page has no published inspection data.", "此页面暂无已发布的检查数据。"),
        )
      if (!response.ok)
        throw new Error(
          label(
            "Could not inspect this page. Try opening the inspector again.",
            "无法检查此页面，请重新打开检查面板。",
          ),
        )
      const html = await response.text()
      if (!signal.aborted) setInspection({ html })
    } catch (failure) {
      if (!signal.aborted)
        setInspection({
          error:
            failure instanceof Error
              ? failure.message
              : label("Could not inspect this page.", "无法检查此页面。"),
        })
    }
  }
  function open(next: EditorView, trigger: HTMLElement) {
    if (!canLeaveStudio()) return
    returnFocus = trigger
    if (dirty() || source()?.preview !== undefined || previewRequest) switchView(next)
    else {
      setView(next)
      void run(reload)
    }
    placeFor(next)
  }
  function switchView(next: EditorView) {
    const previous = view()
    const sourceText = draft()
    const edits = siteEdits()
    setView(next)
    if (next === "source" && Object.keys(edits).length)
      void run(async () => {
        const patched = await patchSite(sourceText, edits)
        const cleared = {}
        setDraft(patched)
        setSiteEdits(cleared)
        await previewDraft(patched, cleared)
      })
    else if (previous === "source" && next !== "source")
      void run(async () => {
        setFields(await request<Fields>("config-fields", { source: sourceText }))
        await previewDraft()
      })
  }
  function editSource(value: string) {
    setDraft(value)
    setError("")
    setNotice("")
    schedulePreview()
  }
  function setDraftValue(field: string, value: string, baseline: string) {
    const edits = { ...siteEdits() }
    if (value === baseline) delete edits[field]
    else edits[field] = value
    setSiteEdits(edits)
    setError("")
    setNotice("")
    schedulePreview()
  }
  function setField(field: string, value: string | null) {
    if (value === null) return
    if (!source()) {
      void run(async () => {
        await reload()
        setField(field, value)
      })
      return
    }
    const baseline = fields()
    if (!baseline) return
    if (field === "palette" && (siteEdits().accent || baseline.values.accent)) {
      editSettings({ ...siteEdits(), accent: null, palette: value })
      return
    }
    const values = { ...baseline.values, ...siteEdits(), [field]: value }
    setDraftValue(field, value, baseline.values[field] ?? layoutDefault(field) ?? "")
    if (field === "preset") setActiveTheme(value)
    void showPreview({ values })
  }
  function editSettings(edits: Record<string, string | null>) {
    const current = draft()
    void run(async () => {
      const source = await patchSite(current, edits)
      const next = await request<Fields>("config-fields", { source })
      setDraft(source)
      setFields(next)
      setSiteEdits({})
      await previewDraft()
      await showPreview(next)
    })
  }

  function restoreDefaults() {
    const keys = Object.keys(fields()?.values ?? {}).filter((key) => key !== "title")
    const edits: Record<string, string | null> = Object.fromEntries(keys.map((key) => [key, null]))
    const title = siteEdits().title
    if (title !== undefined) edits.title = title
    editSettings(edits)
  }

  function exportTheme() {
    const current = draft()
    const edits = siteEdits()
    void run(async () => {
      const source = await patchSite(current, edits)
      const { theme } = await request<Fields>("config-fields", { source })
      resolveTheme(theme)
      const config =
        'import { defineConfig } from "@docs-sdk-dev/site/config"\n\nexport default defineConfig(' +
        JSON.stringify({ site: { theme } }, null, 2) +
        ")\n"
      const link = document.createElement("a")
      link.href = URL.createObjectURL(new Blob([config], { type: "text/plain;charset=utf-8" }))
      link.download = "docs.config.ts"
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setNotice("exported")
      await previewDraft()
    })
  }
  async function patchSite(sourceText: string, edits: Record<string, string | null>) {
    let candidate = sourceText
    for (const [field, value] of Object.entries(edits)) {
      const patched = await request<{ source: string }>("config-field", {
        source: candidate,
        field,
        value,
      })
      candidate = patched.source
    }
    return candidate
  }
  function save() {
    const current = source()
    const sourceText = draft()
    const edits = siteEdits()
    if (!current) return
    void run(async () => {
      const input = { expected: current.revision, candidate: await patchSite(sourceText, edits) }
      const checked = await request<{ review: string }>("config-review", input)
      const saved = await request<Fields & { revision: string }>("config-save", {
        ...input,
        review: checked.review,
      })
      setSource({ ...current, ...saved, source: input.candidate, preview: undefined })
      setDraft(input.candidate)
      setSiteEdits({})
      setFields(saved)
      setNotice("building")
    })
  }
  function updatePreviewStyle(css: string) {
    document.head.querySelector("style[data-docs-preview-tokens]")?.remove()
    if (css) {
      const element = document.createElement("style")
      element.dataset.docsPreviewTokens = ""
      element.textContent = css
      document.head.append(element)
    }
  }
  function previewHeader(root: HTMLElement) {
    const rail = document.querySelector(".layout > .ui-sidebar-rail")
    const bar = document.querySelector(".bar")
    if (!rail || !bar) return
    const position = root.dataset.docsHeader
    const dock =
      root.hasAttribute("data-docs-islands-theme") &&
      (position === "hidden" || (position !== "top" && !!bar.querySelector(".docs-composition")))
    // Keep the mounted controls and return them to the original slot on reset.
    if (dock && !bar.classList.contains("docs-docked")) {
      const space = document.createElement("div")
      space.className = "docs-mobile-bar-space"
      bar.before(space)
      bar.classList.add("docs-docked")
      rail.prepend(bar)
    } else if (!dock && bar.classList.contains("docs-docked")) {
      const space = document.querySelector(".docs-mobile-bar-space")
      if (!space) return
      bar.classList.remove("docs-docked")
      space.replaceWith(bar)
    }
  }
  async function showPreview(result: Pick<PreviewResult, "values"> & { theme?: ThemeConfig }) {
    const version = ++previewVersion
    const root = document.documentElement
    const original = untrack(source)?.values
    const setting = (key: string, fallback?: string) =>
      result.values[key] ?? (original?.[key] === undefined ? fallback : undefined)
    const preset = setting("preset", publishedPreset) ?? "default"
    const appearance = setting("appearance", publishedAppearance)
    const chrome = themeChromeAttributes(
      Object.fromEntries(
        (Object.keys(themeChromeChoices) as (keyof typeof themeChromeChoices)[]).map((key) => [
          key,
          setting(key === "appearance" ? "appearancePlacement" : key, publishedChrome[key]),
        ]),
      ),
    )
    const switchLayout =
      root.dataset.docsPreset !== preset ||
      Object.entries(chrome).some(([name, value]) => root.getAttribute(name) !== (value ?? null))
    const reading = switchLayout ? capturePreviewReading() : undefined
    const settings = result.theme ?? untrack(fields)?.theme
    const config: ThemeConfig = { ...settings, preset }
    const css =
      !result.theme && root.dataset.docsPreset === preset
        ? undefined
        : themes.some((item) => item.value === preset)
          ? themeTokenStyles(resolveTheme(config))
          : ""

    function update() {
      if (version !== previewVersion) return
      if (css) setInputDefaults(themeInputDefaults(config))
      root.dataset.docsPreset = preset
      root.toggleAttribute(
        "data-docs-islands-theme",
        root.hasAttribute("data-docs-islands-site") && preset === "default",
      )
      for (const [name, value] of Object.entries(chrome)) {
        if (value) root.setAttribute(name, value)
        else root.removeAttribute(name)
      }
      previewHeader(root)
      placeSiteAppearance()
      syncHeadingPermalinks()
      if (appearance !== previewAppearance) {
        previewAppearance = appearance
        if (appearance && appearance !== "system") root.dataset.docsTheme = appearance
        else delete root.dataset.docsTheme
      }
      const title = document.querySelector(".bar > .brand:not(.docs-mobile-brand)")
      const nextTitle = result.values.title ?? publishedTitle
      if (title && nextTitle) title.textContent = nextTitle
      if (css !== undefined) updatePreviewStyle(css)
      if (reading) restorePreviewReading(reading)
    }

    previewSwitching = switchLayout
    try {
      if (switchLayout) await presentPreview(untrack(previewEffect), update)
      else update()
    } finally {
      if (version === previewVersion) {
        previewSwitching = false
        requestAnimationFrame(place)
      }
    }
  }
  async function previewDraft(sourceText = draft(), edits = siteEdits()) {
    const original = source()
    if (!original) return
    const candidate = await patchSite(sourceText, edits)
    if (candidate !== (original.preview ?? original.source)) {
      const reset = candidate === original.source
      const result = reset
        ? await request<PreviewResult>("config-reset", {})
        : await request<PreviewResult>("config-preview", { expected: original.revision, candidate })
      if (sourceText === draft() && edits === siteEdits()) await showPreview(result)
      setSource({ ...original, preview: reset ? undefined : candidate })
      setActiveTheme(document.documentElement.dataset.docsPreset ?? "default")
    }
  }

  function schedulePreview() {
    clearTimeout(previewTimer)
    previewTimer = setTimeout(() => {
      if (busy() || previewRequest) {
        schedulePreview()
        return
      }
      const sourceText = draft()
      const edits = siteEdits()
      previewRequest = previewDraft()
        .catch((failure: unknown) => {
          if (sourceText === draft() && edits === siteEdits())
            setError(failure instanceof Error ? failure.message : String(failure))
        })
        .finally(() => {
          previewRequest = undefined
        })
    }, 180)
  }

  function resetPreview() {
    void run(async () => {
      await showPreview(await request<PreviewResult>("config-reset", {}))
      await reload()
      setActiveTheme(document.documentElement.dataset.docsPreset ?? "default")
    })
  }
  const canEdit = (key: string) => fields()?.editable.includes(key) ?? false
  const needsSource = () =>
    studio &&
    fields() &&
    (view() === "theme"
      ? themeInputs.some(({ key }) => !canEdit(key))
      : view() === "configuration" && choiceFields.some(({ key }) => !canEdit(key)))
  function openConfigSource() {
    switchView("source")
    placeFor("source")
    requestAnimationFrame(() => {
      const tabs = document.querySelector(".docs-dev-config-tabs")
      const target =
        tabs?.querySelector("textarea:enabled") ??
        tabs?.querySelector('[role="tab"][aria-selected="true"]')
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    })
  }
  const heading = () =>
    ({
      theme: label("Theme", "主题"),
      configuration: label("Config", "配置"),
      source: label("Config", "配置"),
      inspection: label("Inspect this page", "检查此页"),
      studio: "Studio",
    })[view() ?? "theme"]
  const layoutDefault = (field: string) => {
    const islands = (siteEdits().preset ?? fields()?.values.preset ?? activeTheme()) === "default"
    if (field === "palette" && islands) return "slate"
    if (field === "footer" || field === "mobileFooter") return islands ? "hidden" : "fixed"
    return defaultValues[field]
  }
  const colorSettings = () => siteEdits().preset ?? fields()?.values.preset ?? activeTheme()
  const ChoiceField = (props: { field: Choice }) => (
    <div class="docs-dev-field docs-dev-choice">
      <Select
        label={label(props.field.label)}
        showLabel
        items={props.field.items.map(([value, name]) => ({ value, label: label(name) }))}
        value={
          siteEdits()[props.field.key] ??
          fields()?.values[props.field.key] ??
          layoutDefault(props.field.key) ??
          (props.field.key === "palette" ? undefined : "fixed")
        }
        disabled={
          busy() ||
          !canEdit(props.field.key) ||
          (props.field.key === "sections" &&
            (siteEdits().header ?? fields()?.values.header) === "top")
        }
        onValueChange={(value) => setField(props.field.key, value)}
        popup={{ class: "docs-control-menu docs-dev-select", sideOffset: 4 }}
      />
    </div>
  )

  const ConfigurationFields = () => (
    <div class="docs-dev-settings-grid">
      <For each={configColumns}>
        {(column) => (
          <div class="docs-dev-settings-column">
            <For each={column}>
              {(group) => (
                <Show when={group.id === "site" || colorSettings() === "default"}>
                  <section class="docs-dev-settings-group" aria-label={label(group.label)}>
                    <h3>{label(group.label)}</h3>
                    <Show when={group.id === "site"}>
                      <Field class="docs-dev-field">
                        <FieldLabel>{label("Site title", "站点标题")}</FieldLabel>
                        <Input
                          disabled={busy() || !canEdit("title")}
                          value={siteEdits().title ?? fields()?.values.title ?? ""}
                          onValueChange={(value) =>
                            setDraftValue("title", value, fields()?.values.title ?? "")
                          }
                        />
                      </Field>
                    </Show>
                    <For each={choiceFields.filter((field) => field.group === group.id)}>
                      {(field) => <ChoiceField field={field} />}
                    </For>
                  </section>
                </Show>
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  )

  const ThemeFields = () => (
    <div class="docs-dev-fields">
      <For
        each={choiceFields.filter((field) => field.group === "theme" || field.key === "appearance")}
      >
        {(field) => <ChoiceField field={field} />}
      </For>
      <For each={themeInputs}>
        {(field) => (
          <Field class="docs-dev-field">
            <FieldLabel>{label(field.label)}</FieldLabel>
            <div class="docs-dev-token" data-font={field.key.endsWith("Font") || undefined}>
              <Show when={field.color}>
                <span
                  aria-hidden="true"
                  style={{
                    background:
                      siteEdits()[field.key] ??
                      fields()?.values[field.key] ??
                      inputDefaults()[field.key],
                  }}
                />
              </Show>
              <Input
                disabled={busy() || !canEdit(field.key)}
                title={
                  field.key.endsWith("Font")
                    ? (siteEdits()[field.key] ??
                      fields()?.values[field.key] ??
                      inputDefaults()[field.key])
                    : undefined
                }
                value={
                  siteEdits()[field.key] ??
                  fields()?.values[field.key] ??
                  inputDefaults()[field.key]
                }
                onValueChange={(value) =>
                  setDraftValue(field.key, value.trim(), fields()?.values[field.key] ?? "")
                }
              />
            </div>
          </Field>
        )}
      </For>
    </div>
  )

  const SourceEditor = () => (
    <Field class="docs-dev-source-field">
      <FieldLabel>{source()?.file}</FieldLabel>
      <Textarea spellcheck={false} disabled={busy()} value={draft()} onValueChange={editSource} />
    </Field>
  )

  const StudioTrigger = () => (
    <Tooltip type="description" closeDelay={120} disabled={view() === "studio"}>
      <Button
        render={(trigger) => <TooltipTrigger {...trigger} />}
        class="docs-dev-studio-trigger"
        aria-label="Studio"
        aria-haspopup="dialog"
        aria-expanded={view() === "studio" ? "true" : "false"}
        disabled={loadingEditor() || busy()}
        data-current={view() === "studio" || undefined}
        onClick={(event) => openStudio(event.currentTarget)}
      >
        <Icon name="studio" />
        <span aria-hidden="true">Studio</span>
      </Button>
      <TooltipContent sideOffset={8}>{text("Pages and reviews", "页面与审阅")}</TooltipContent>
    </Tooltip>
  )
  return (
    <div class="docs-dev-tools">
      <Show when={studio}>
        {(tools) => {
          const Overlay = tools().overlay
          return (
            <Overlay
              panelOpen={view() !== undefined}
              editing={editingPage()}
              edit={() => editPage(false)}
              refresh={() =>
                editingPage() ? refreshEditedRoute(location.pathname) : location.reload()
              }
              open={(source) => {
                const button = (
                  editingPage() ? editorHost : expandedPanel
                ).querySelector<HTMLElement>(".docs-dev-studio-trigger")
                if (button) openStudio(button, source)
              }}
            />
          )
        }}
      </Show>
      <div
        ref={(node) => {
          docking = node
        }}
        class="docs-dev-docking"
        data-active={dragging() || undefined}
        aria-hidden="true"
      >
        <For each={dockNames}>
          {(name, index) => (
            <span
              class="docs-dev-dock-target"
              data-selected={targetDock() === index() || undefined}
              data-dock={index()}
            >
              <Icon name={name.startsWith("Top") ? "top" : "bottom"} />
            </span>
          )}
        </For>
      </div>
      <div
        class="docs-dev-dock"
        inert={studio?.arranging()}
        ref={(node) => {
          frame = node
        }}
        data-dock={dock()}
        data-expanded={dockOpen() || undefined}
        data-editing={editingPage() || undefined}
        onTransitionEnd={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.propertyName === "transform") delete event.currentTarget.dataset.snapping
          if (["inline-size", "width", "block-size", "height"].includes(event.propertyName))
            delete event.currentTarget.dataset.resizing
        }}
      >
        <Tooltip type="description" closeDelay={120}>
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            ref={(node) => {
              launcher = node
            }}
            class="docs-dev-launch"
            aria-label={label("Open Docs DevTools", "打开 Docs DevTools")}
            aria-hidden={dockOpen() ? "true" : undefined}
            inert={dockOpen()}
            onClick={(event) => {
              if (event.detail === 0 || !draggedLauncher) toggle()
            }}
            onPointerDown={startDrag}
            onKeyDown={moveByKey}
          >
            <Icon name="code" />
          </Button>
          <TooltipContent sideOffset={8}>
            {label("Open Docs DevTools", "打开 Docs DevTools")}
          </TooltipContent>
        </Tooltip>
        <Tooltip type="description" closeDelay={120}>
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            class="docs-dev-grip"
            aria-label={label("Move toolbar with arrow keys or drag", "拖动或使用方向键移动工具栏")}
            aria-hidden={!dockOpen() ? "true" : undefined}
            inert={!dockOpen()}
            onPointerDown={startDrag}
            onKeyDown={moveByKey}
          >
            <Icon name="grip" />
          </Button>
          <TooltipContent sideOffset={8}>
            {label(
              "Drag to move · Use the arrow keys to dock",
              "拖动工具栏，或按方向键选择停靠位置",
            )}
          </TooltipContent>
        </Tooltip>
        <div
          ref={(node) => {
            expandedPanel = node
          }}
          class="docs-dev-expanded"
          aria-hidden={!expanded() || editingPage() ? "true" : undefined}
          inert={!expanded() || editingPage()}
        >
          <Show when={props.canEditPage}>
            <Tooltip type="description" closeDelay={120}>
              <Button
                render={(trigger) => <TooltipTrigger {...trigger} />}
                ref={(node) => {
                  editButton = node
                }}
                class="docs-dev-mode"
                aria-label={
                  loadingEditor()
                    ? label("Loading editor…", "正在打开编辑模式…")
                    : label("Edit page", "编辑页面")
                }
                aria-busy={loadingEditor() ? "true" : undefined}
                aria-disabled={loadingEditor() ? "true" : undefined}
                onClick={() => void editPage()}
              >
                <span class="docs-dev-mode-indicator" aria-hidden="true" />
                <span class="docs-dev-mode-label">{label("Edit", "编辑")}</span>
              </Button>
              <TooltipContent sideOffset={8}>
                {editorError() || label("Edit page", "编辑页面")}
              </TooltipContent>
            </Tooltip>
          </Show>
          <Show when={studio}>
            <StudioTrigger />
          </Show>
          <Toolbar aria-label="Docs DevTools" class="docs-dev-actions">
            <Tooltip type="description" closeDelay={120}>
              <ToolbarButton
                render={(trigger) => <TooltipTrigger {...trigger} />}
                aria-label={label("Config", "配置")}
                data-current={view() === "configuration" || view() === "source" || undefined}
                onClick={(event) => open("configuration", event.currentTarget)}
              >
                <Icon name="settings" />
              </ToolbarButton>
              <TooltipContent sideOffset={8}>
                {label("Site configuration", "站点配置")}
              </TooltipContent>
            </Tooltip>
            <Tooltip type="description" closeDelay={120}>
              <ToolbarButton
                render={(trigger) => <TooltipTrigger {...trigger} />}
                aria-label={label("Theme", "主题")}
                ref={(node) => {
                  themeButton = node
                }}
                data-current={view() === "theme" || undefined}
                onClick={(event) => open("theme", event.currentTarget)}
              >
                <Icon name="theme" />
              </ToolbarButton>
              <TooltipContent sideOffset={8}>{label("Theme settings", "主题设置")}</TooltipContent>
            </Tooltip>
            <Show when={props.canInspect}>
              <Tooltip type="description" closeDelay={120}>
                <ToolbarButton
                  render={(trigger) => <TooltipTrigger {...trigger} />}
                  class="docs-dev-inspect-icon"
                  data-current={view() === "inspection" || undefined}
                  onClick={(event) => void openInspection(event.currentTarget)}
                  aria-label={label("Inspect this page", "检查此页")}
                >
                  <Icon name="inspect" />
                </ToolbarButton>
                <TooltipContent sideOffset={8}>
                  {label("Inspect this page", "检查此页")}
                </TooltipContent>
              </Tooltip>
            </Show>
          </Toolbar>
          <Tooltip type="description" closeDelay={120}>
            <Select
              renderTrigger={(trigger) => <TooltipTrigger {...trigger} />}
              label={label("Switch theme", "切换主题")}
              items={themes}
              value={activeTheme()}
              onValueChange={(value) => setField("preset", value)}
              disabled={busy()}
              triggerClass="docs-dev-quick-theme"
              leading={<Icon name="layout" />}
              popup={{
                class: "docs-control-menu docs-dev-theme-menu",
                side: dock() < 3 ? "bottom" : "top",
                sideOffset: 6,
              }}
            />
            <TooltipContent sideOffset={8}>
              {label("Switch theme preset", "切换预设主题")} ·{" "}
              {themes.find((theme) => theme.value === activeTheme())?.label ?? activeTheme()}
            </TooltipContent>
          </Tooltip>
          <Menu>
            <Tooltip type="description" closeDelay={120}>
              <MenuTrigger
                render={(trigger) => <TooltipTrigger {...trigger} />}
                aria-label={label("Toolbar preferences", "工具栏偏好设置")}
                class="docs-dev-icon"
              >
                <Icon name="more" />
              </MenuTrigger>
              <TooltipContent sideOffset={8}>
                {label("Toolbar preferences", "工具栏偏好设置")}
              </TooltipContent>
            </Tooltip>
            <MenuContent
              class="docs-control-menu docs-dev-preferences"
              side={dock() < 3 ? "bottom" : "top"}
              align="end"
              sideOffset={6}
            >
              <MenuCheckboxItem
                value="pinned"
                checked={pinned()}
                onCheckedChange={(checked) => {
                  setPinned(checked)
                  remember(dock(), true, previewEffect(), checked)
                }}
              >
                <Icon name="pin" /> {label("Always show toolbar", "始终显示工具栏")}
                <MenuItemIndicator keepMounted class="docs-dev-checkbox">
                  <Icon name="check" />
                </MenuItemIndicator>
              </MenuCheckboxItem>
              <MenuCheckboxItem
                value="blur-preview"
                checked={previewEffect() === "blur"}
                closeOnSelect
                onCheckedChange={(checked) => {
                  const effect = checked ? "blur" : "fade"
                  setPreviewEffect(effect)
                  remember(dock(), expanded(), effect)
                }}
              >
                <Icon name="theme" /> {label("Blur preview transitions", "切换预览时使用模糊效果")}
                <MenuItemIndicator keepMounted class="docs-dev-checkbox">
                  <Icon name="check" />
                </MenuItemIndicator>
              </MenuCheckboxItem>
              <MenuSub>
                <MenuSubTrigger>
                  <Icon name="move" /> {label("Dock position", "停靠位置")}
                </MenuSubTrigger>
                <MenuSubContent class="docs-control-menu docs-dev-dock-menu">
                  <MenuRadioGroup
                    value={String(dock())}
                    onValueChange={(value) => snap(Number(value))}
                  >
                    <For each={dockNames}>
                      {(name, index) => (
                        <MenuRadioItem value={String(index())} closeOnSelect>
                          {label(name)}
                          <MenuItemIndicator class="docs-dev-radio-indicator">
                            <Icon name="check" />
                          </MenuItemIndicator>
                        </MenuRadioItem>
                      )}
                    </For>
                  </MenuRadioGroup>
                </MenuSubContent>
              </MenuSub>
              <MenuItem onSelect={() => snap(defaultDock)}>
                <Icon name="reset" /> {label("Reset position", "重置位置")}
              </MenuItem>
            </MenuContent>
          </Menu>
          <Tooltip type="description" closeDelay={120}>
            <Button
              render={(trigger) => <TooltipTrigger {...trigger} />}
              class="docs-dev-icon"
              aria-label={label("Collapse DevTools", "收起 DevTools")}
              disabled={pinned()}
              onClick={toggle}
            >
              <Icon name="minus" />
            </Button>
            <TooltipContent sideOffset={8}>
              {label("Collapse DevTools", "收起 DevTools")}
            </TooltipContent>
          </Tooltip>
        </div>
        <div
          ref={(node) => {
            editorHost = node
          }}
          class="docs-dev-editor-host"
          aria-hidden={!editingPage() ? "true" : undefined}
          inert={!editingPage()}
        >
          <div
            ref={(node) => {
              editorMount = node
            }}
          />
          <Show when={studio}>
            {(tools) => {
              const Preview = tools().preview
              return (
                <>
                  <Preview active={editingPage() && !view() && !tools().arranging()} />
                  <StudioTrigger />
                </>
              )
            }}
          </Show>
        </div>
      </div>
      <Show
        when={
          inlineControlsMounted() &&
          document.documentElement.hasAttribute("data-docs-chrome-layout")
        }
      >
        <LayoutEditor
          text={label}
          studio={!!studio}
          request={request}
          refresh={() => refreshEditedRoute(location.pathname)}
        />
      </Show>
      <Dialog
        open={view() !== undefined}
        modal={false}
        closeOnOutsidePress
        onOpenChange={(open, detail) => {
          if (open) return
          // The dock button handles its own toggle on click, after outside-press.
          if (
            view() === "studio" &&
            detail.reason === "outside-press" &&
            returnFocus &&
            detail.event?.composedPath().includes(returnFocus)
          )
            return detail.cancel()
          if (busy() || !canLeaveStudio()) detail.cancel()
          else {
            if (view() === "inspection") inspectionRequest?.abort()
            setView(undefined)
          }
        }}
      >
        <DialogContent
          class="docs-dev-dialog"
          data-studio={view() === "studio" || undefined}
          data-compact-source={(view() === "source" && panelPosition().height < 320) || undefined}
          data-dock-row={dock() < 3 ? "top" : "bottom"}
          style={{
            "--inspector-x": `${panelPosition().left}px`,
            "--inspector-y": `${panelPosition().top}px`,
            "--inspector-width": `${panelPosition().width}px`,
            "--inspector-height": `${panelPosition().height}px`,
          }}
          initialFocus={view() === "inspection" || view() === "studio" ? "content" : undefined}
          finalFocus={() => returnFocus ?? null}
        >
          <div class="docs-dev-heading">
            <div>
              <DialogTitle>{heading()}</DialogTitle>
              <DialogDescription class="docs-dev-description">
                <Show
                  when={!needsSource()}
                  fallback={
                    <>
                      {label("Some settings are read-only here.", "此处部分设置只读。")}{" "}
                      <Button
                        class="docs-dev-config-source"
                        disabled={busy()}
                        onClick={openConfigSource}
                      >
                        {label("Edit config source", "编辑配置源码")}
                      </Button>
                    </>
                  }
                >
                  {view() === "studio"
                    ? text(
                        "Page tools and local Autopilot reviews.",
                        "管理页面，查看本地审阅结果。",
                      )
                    : view() === "inspection"
                      ? label(
                          "Published metadata, sources, evidence, and diagnostics for the current page.",
                          "查看当前页面的元数据、来源、依据和诊断信息。",
                        )
                      : view() === "theme"
                        ? label(
                            "Preview colors, typography, layout and motion.",
                            "预览颜色、排版、布局和动效。",
                          )
                        : label("Edit navigation and site settings.", "编辑导航与站点设置。")}
                </Show>
              </DialogDescription>
            </div>
            <DialogClose
              aria-label={
                view() === "studio"
                  ? text("Close Studio", "关闭 Studio")
                  : view() === "inspection"
                    ? label("Close page inspector", "关闭页面检查")
                    : label("Close DevTools settings", "关闭 DevTools 设置")
              }
            >
              <Icon name="close" />
            </DialogClose>
          </div>
          <Show when={view() === "inspection"}>
            <div class="docs-dev-editor docs-dev-inspection">
              <Show
                when={inspection()}
                fallback={<p role="status">{label("Loading inspection…", "正在检查页面…")}</p>}
              >
                {(result) => {
                  const report = result()
                  return "html" in report ? (
                    <div innerHTML={report.html} />
                  ) : (
                    <p class="docs-dev-error" role="alert">
                      {report.error}
                    </p>
                  )
                }}
              </Show>
            </div>
          </Show>
          <Show when={view() === "studio" && studio}>
            {(tools) => {
              const Panel = tools().panel
              return (
                <Panel
                  editing={editingPage()}
                  source={studioSource}
                  guard={(check) => {
                    studioGuard = check
                  }}
                  edit={editPage}
                  close={closeStudio}
                  refresh={() =>
                    editingPage() ? refreshEditedRoute(location.pathname) : location.reload()
                  }
                />
              )
            }}
          </Show>
          <Show when={view() !== "inspection" && view() !== "studio"}>
            <Show when={source()}>
              <Show
                when={view() !== "theme"}
                fallback={
                  <div class="docs-dev-editor">
                    <ThemeFields />
                  </div>
                }
              >
                <Tabs
                  class="docs-dev-config-tabs"
                  value={view() === "source" ? "source" : "configuration"}
                  activation="manual"
                  onValueChange={(next, details) => {
                    if (busy() || (next !== "configuration" && next !== "source")) details.cancel()
                    else switchView(next)
                  }}
                >
                  <TabsList
                    class="docs-dev-tabs"
                    aria-label={label("Configuration editor", "站点配置")}
                  >
                    <TabsTab value="configuration">{label("Settings", "设置")}</TabsTab>
                    <TabsTab value="source">{label("Source", "源码")}</TabsTab>
                  </TabsList>
                  <TabsPanel value="configuration" class="docs-dev-editor">
                    <ConfigurationFields />
                  </TabsPanel>
                  <TabsPanel value="source" class="docs-dev-editor docs-dev-source-panel">
                    <SourceEditor />
                  </TabsPanel>
                </Tabs>
              </Show>
            </Show>
            <Show when={editorError() || error()}>
              <p class="docs-dev-error" role="alert">
                {editorError() || error()}
              </p>
            </Show>
            <div class="docs-dev-footer">
              <div class="docs-dev-footer-status">
                <Show when={!studio && (view() === "configuration" || view() === "source")}>
                  <a href="/__docs/workbench">Open Workbench</a>
                </Show>
                <span role="status">{busy() ? label("Updating…", "正在更新…") : noticeText()}</span>
              </div>
              <div>
                <Show when={view() === "theme"}>
                  <Button disabled={busy()} onClick={restoreDefaults}>
                    {label("Defaults", "恢复默认")}
                  </Button>
                  <Button disabled={busy()} onClick={exportTheme}>
                    {label("Export", "导出")}
                  </Button>
                </Show>
                <Button disabled={busy() || !dirty()} onClick={resetPreview}>
                  {label("Reset", "重置")}
                </Button>
                <Button data-variant="solid" disabled={busy() || !dirty()} onClick={save}>
                  {label("Save", "保存")}
                </Button>
              </div>
            </div>
          </Show>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function mountDevToolbar(studio?: StudioTools) {
  const root = document.getElementById("docs-dev-toolbar")
  if (root)
    render(
      () => (
        <DevToolbar
          studio={studio}
          canInspect={root.hasAttribute("data-page-inspection")}
          canEditPage={root.hasAttribute("data-page-editing")}
        />
      ),
      root,
    )
}
