import { applyLayout, attrs, key, needsChrome, read, type Choices } from "./preferences.js"
import "@docs-sdk-dev/web/internal/preference-panel.css"
import "./reader-appearance.css"

export type { Choices } from "./preferences.js"

function preferences() {
  try {
    return read(window.localStorage, key)
  } catch {
    return {}
  }
}

const copy = {
  en: {
    title: "Reading settings",
    trigger: "Appearance",
    description: "Preview changes on this device.",
    theme: "Theme preset",
    scheme: "Color mode",
    system: "System",
    light: "Light",
    dark: "Dark",
    header: "Page header",
    footer: "Footer",
    group: "Group dimension selectors",
    sections: "Section navigation",
    horizontal: "Horizontal",
    vertical: "Vertical",
    sectionsHint: "In the sidebar or mobile menu",
    reset: "Reset",
    close: "Close settings",
  },
  zh: {
    title: "阅读设置",
    trigger: "外观",
    description: "只影响此设备上的阅读外观。",
    theme: "主题预设",
    scheme: "配色",
    system: "跟随系统",
    light: "浅色",
    dark: "深色",
    header: "顶部页眉",
    footer: "页脚",
    group: "维度选择器分组",
    sections: "二级导航",
    horizontal: "横排",
    vertical: "竖排",
    sectionsHint: "应用于侧栏和手机菜单",
    reset: "恢复默认",
    close: "关闭设置",
  },
}

export type Labels = (typeof copy)["en"]

const chromeLoads = new WeakMap<Document, Promise<void>>()

export function mountTheme(document: Document, signal: AbortSignal) {
  void mountSettings(document, signal).catch((error: unknown) => {
    if (!signal.aborted) console.error("Could not mount reading settings.", error)
  })
}

async function mountSettings(document: Document, signal: AbortSignal) {
  const root = document.documentElement
  if (signal.aborted || !root.hasAttribute("data-docs-islands-theme")) return
  const plugin = document.querySelector<HTMLScriptElement & { defaults?: Element }>(
    '[data-docs-plugin="reader-appearance"]',
  )
  const appearance = document.querySelector<HTMLElement>("[data-docs-appearance-select]")
  if (!plugin || !appearance) return
  // The landing page already renders the launcher and needs no client renderer to bind it.
  if (!appearance.querySelector("[data-official-reader-settings]")) {
    const [render, ReaderSettingsLauncher] = await Promise.all([
      import("@solidjs/web").then((module) => module.render),
      import("./launcher.jsx").then((module) => module.ReaderSettingsLauncher),
    ])
    if (signal.aborted || !appearance.isConnected) return
    const slot = document.createElement("div")
    const unmount = render(() => ReaderSettingsLauncher({ locale: root.lang }), slot)
    appearance.append(...slot.childNodes)
    signal.addEventListener("abort", unmount, { once: true })
  }
  const host = appearance.querySelector<HTMLElement>("[data-official-reader-settings]")
  const launcher = host?.querySelector<HTMLButtonElement>(".reader-settings-trigger")
  if (!host || !launcher || !host.inert) return
  host.inert = false
  const defaults = (plugin.defaults ??= root.cloneNode(false) as Element)
  const initial = attrs.map((name) => defaults.getAttribute(name))
  const text = root.lang.toLowerCase().startsWith("zh") ? copy.zh : copy.en
  const tokens =
    document.head.querySelector<HTMLStyleElement>("style[data-reader-tokens]") ??
    document.createElement("style")
  tokens.dataset.readerTokens = ""
  let tokenLoad: Promise<void> | undefined
  const loadTokens = () =>
    (tokenLoad ??= import("./tokens.js").then(({ swatchCss }) => {
      if (signal.aborted || tokens.isConnected) return
      tokens.textContent = swatchCss
      document.head.append(tokens)
    }))
  // Keep optional chrome CSS off the default reading path. A loaded link persists across soft navigation.
  const loadChrome = () => {
    if (document.querySelector('link[rel="stylesheet"][data-docs-chrome-style]'))
      return Promise.resolve()
    const hint = document.querySelector<HTMLLinkElement>("link[data-docs-chrome-style]")
    if (!hint) return Promise.resolve()
    const current = chromeLoads.get(document)
    if (current) return current
    const next = new Promise<void>((resolve, reject) => {
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = hint.href
      link.onload = () => resolve()
      link.onerror = () => {
        link.remove()
        chromeLoads.delete(document)
        reject(new Error("Could not load optional reading layout styles."))
      }
      hint.after(link)
    })
    chromeLoads.set(document, next)
    return next
  }
  let application = 0
  const applyWhenReady = (value: Choices) => {
    const request = ++application
    const applySettings = () => {
      applyLayout(root, attrs, initial, value)
      applyTheme(value)
    }
    if (!needsChrome(value)) {
      applySettings()
      return
    }
    void loadChrome()
      .then(() => {
        if (!signal.aborted && request === application) applySettings()
      })
      .catch((error: unknown) => console.error("Could not update the reading layout.", error))
  }
  const applyTheme = (value: Choices) => {
    if (value.theme === "uisdk") {
      root.dataset.docsReaderTheme = "uisdk"
      void loadTokens().catch((error: unknown) =>
        console.error("Could not load appearance tokens.", error),
      )
    } else delete root.dataset.docsReaderTheme
  }
  let settings = preferences()
  let panel: ReturnType<typeof import("./panel.jsx").openReaderPanel> | undefined
  const media = matchMedia("(width <= 760px)")
  const sync = (value: Choices) => {
    settings = value
    applyWhenReady(value)
    panel?.sync(value, media.matches)
  }
  media.addEventListener("change", () => sync(settings), { signal })
  const update = (value: Choices, reset = false) => {
    sync(value)
    try {
      if (reset) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Preview remains available when browser storage is disabled.
    }
  }
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key !== key && event.key !== null) return
      sync(preferences())
    },
    { signal },
  )
  applyWhenReady(settings)

  // The native launcher keeps the optional popover and its controls off the reading path.
  const loadPanel = () => import("./panel.jsx")
  for (const event of ["pointerenter", "pointerdown", "focus"] as const)
    launcher.addEventListener(event, () => void loadPanel().catch(() => {}), { once: true, signal })
  launcher.addEventListener(
    "click",
    async () => {
      if (launcher.hasAttribute("aria-busy")) return
      launcher.setAttribute("aria-busy", "true")
      try {
        const { openReaderPanel } = await loadPanel()
        if (signal.aborted) return
        launcher.remove()
        panel = openReaderPanel(host, text, initial, settings, media.matches, update)
      } catch (error) {
        if (!signal.aborted) {
          host.append(launcher)
          console.error("Could not open reading settings.", error)
        }
      } finally {
        launcher.removeAttribute("aria-busy")
      }
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      panel?.dispose()
      // The shell survives soft navigation. Only retire the page's listeners and panel.
      host.inert = true
      if (launcher.parentNode !== host) host.append(launcher)
    },
    { once: true },
  )
}
