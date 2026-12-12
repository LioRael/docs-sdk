import { playCode, snapshotCode } from "./code-motion.ts"
import { motionPolicy } from "./motion-policy.ts"
import "./install-motion.css"

// The preview reuses the command node. Prepare it only inside its final panel.
const installation = "[data-docs-package-install]:not(ul, [data-docs-tab-preview])"
const panelSelector = '[role="tabpanel"]'
const commandSelector = "pre > code, code[data-docs-install-command]"
const commandPattern = /^(?:npm|pnpm|yarn|bun)[ \t]+(?:install|add)[ \t]+\S[^\n]*(?:\n)?$/

function wrapWord(code: HTMLElement, start: number, end: number) {
  const range = document.createRange()
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const size = (node.textContent ?? "").length
    if (start >= offset && start < offset + size) range.setStart(node, start - offset)
    if (end <= offset + size) {
      range.setEnd(node, end - offset)
      break
    }
    offset += size
  }
  const word = document.createElement("span")
  word.setAttribute("data-docs-install-motion-word", "")
  word.append(range.extractContents())
  range.insertNode(word)
}

function inPolicy(host: Element, page: Element, sections?: readonly string[]) {
  if (!sections) return true
  if (sections.includes(host.closest("section[id]")?.id ?? "")) return true
  const headings = page.querySelectorAll("h2[id], h3[id], h4[id], h5[id], h6[id]")
  let heading: Element | undefined
  for (const next of headings) {
    if (!(next.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_FOLLOWING)) break
    heading = next
  }
  return heading !== undefined && sections.includes(heading.id)
}

function selectedTabIndex(host: HTMLElement) {
  return Array.from(host.querySelectorAll('[role="tab"]'))
    .filter((tab) => tab.closest(installation) === host)
    .findIndex((tab) => tab.getAttribute("aria-selected") === "true")
}

export function mountInstallMotion(signal: AbortSignal) {
  const page = document.querySelector<HTMLElement>("main[data-docs-motion]")
  if (!page || signal.aborted) return
  const policy = motionPolicy(page, "context")
  if (!policy || (policy.content && !policy.content.includes("code"))) return
  const sections = policy.sections
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const prepared = new WeakSet<HTMLElement>()
  let pending:
    | {
        host: HTMLElement
        target?: string
        panel: Element
        index: number
        before: ReturnType<typeof snapshotCode>
      }
    | undefined
  let running: AbortController | undefined

  function update(host: HTMLElement) {
    if (!inPolicy(host, page!, sections)) return
    for (const panel of host.querySelectorAll(panelSelector)) {
      if (panel.closest(installation) !== host) continue
      const code = panel.querySelector<HTMLElement>(commandSelector)
      if (!code || prepared.has(code)) continue
      const text = code.textContent ?? ""
      if (!commandPattern.test(text)) continue
      panel.setAttribute("data-docs-install-motion-panel", "")
      // Work from the end so each range refers to the original source text.
      for (const token of Array.from(text.matchAll(/\S+/g)).reverse())
        wrapWord(code, token.index, token.index + token[0].length)
      prepared.add(code)
    }
    if (pending?.host !== host) return
    const to = host.querySelector(panelSelector + "[data-selected]")
    if (!to || to === pending.panel || (pending.target && to.id !== pending.target)) return
    const code = to.querySelector<HTMLElement>(commandSelector)
    // The React tabs can mark a panel selected before making its code measurable.
    if (!code?.getClientRects().length) return
    const { before, index } = pending
    pending = undefined
    if (!prepared.has(code) || reduced.matches || typeof Element.prototype.animate !== "function")
      return
    const forward = index < selectedTabIndex(host)
    const direction = forward === (getComputedStyle(host).direction !== "rtl") ? 1 : -1
    running?.abort()
    const motion = new AbortController()
    running = motion
    const animations: Animation[] = []
    playCode(
      code,
      before,
      (element, frames, options) => {
        const animation = element.animate(frames, options)
        animations.push(animation)
        return animation
      },
      motion.signal,
      { frame: host, direction },
    )
    motion.signal.addEventListener(
      "abort",
      () => {
        animations.forEach((animation) => animation.cancel())
      },
      { once: true },
    )
  }

  function discover(node: Element, hosts: Set<HTMLElement>) {
    const owner = node.closest<HTMLElement>(installation)
    if (owner) hosts.add(owner)
    for (const host of node.querySelectorAll<HTMLElement>(installation)) hosts.add(host)
  }
  for (const host of page.querySelectorAll<HTMLElement>(installation)) update(host)
  const observer = new MutationObserver((changes) => {
    const hosts = new Set<HTMLElement>()
    for (const change of changes) {
      if (change.target instanceof Element) {
        const owner = change.target.closest<HTMLElement>(installation)
        if (owner) hosts.add(owner)
      }
      for (const added of change.addedNodes) if (added instanceof Element) discover(added, hosts)
    }
    hosts.forEach(update)
  })
  observer.observe(page, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-selected", "data-docs-package-install", "hidden"],
  })
  function capture(tab: Element | false, target?: string | null) {
    pending = undefined
    const host = tab && tab.closest<HTMLElement>(installation)
    if (!host || reduced.matches) return
    update(host)
    const panel = host.querySelector(panelSelector + "[data-selected]")
    const code = panel?.querySelector<HTMLElement>(commandSelector)
    if (!panel || panel.id === target || !code || !prepared.has(code)) return
    running?.abort()
    pending = {
      host,
      target: target ?? undefined,
      panel,
      index: selectedTabIndex(host),
      before: snapshotCode(code),
    }
  }

  const activationKeys = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " "])
  const input = { capture: true, signal }
  page.addEventListener(
    "pointerdown",
    (event) => {
      const tab = event.target instanceof Element && event.target.closest('[role="tab"]')
      const target = tab && tab.getAttribute("aria-controls")
      capture(event.button === 0 && tab ? tab : false, target || undefined)
    },
    input,
  )
  page.addEventListener(
    "keydown",
    (event) => {
      const tab = event.target instanceof Element && event.target.closest('[role="tab"]')
      const activate =
        !event.repeat &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        activationKeys.has(event.key)
      capture(activate && tab ? tab : false)
      const tapped = pending
      if (tapped)
        requestAnimationFrame(() => {
          if (pending === tapped && tapped.panel.hasAttribute("data-selected")) pending = undefined
        })
    },
    input,
  )
  page.addEventListener(
    "pointercancel",
    () => {
      pending = undefined
    },
    input,
  )
  reduced.addEventListener("change", () => running?.abort(), { signal })
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect()
      running?.abort()
    },
    { once: true },
  )
}
