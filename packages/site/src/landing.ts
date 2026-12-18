import { silkScript } from "./landing-silk.js"

/** An image shown in the Islands landing-page preview, with an optional dark version. */
export interface LandingPreview {
  src: string
  darkSrc?: string
  alt: string
}

/** A link in the Islands landing-page introduction. The first action is primary. */
export interface LandingAction {
  label: string
  href: string
  icon?: "arrow" | "github" | "book" | "cube" | "pen" | LandingPreview
  description?: string
  indicator?: "forward" | "external" | "none"
}

/** Content for the Islands landing hero, independent of the Site renderer. */
export interface LandingHero {
  title: string
  layout?: "mark" | "poster" | "index"
  headline?: readonly string[]
  visual?: "silk" | "none" | LandingPreview
  height?: number | `${number}svh` | `${number}rem` | "auto"
  silk?: {
    speed?: number
    interactive?: boolean
    playLabel?: string
    pauseLabel?: string
  }
  description?: string | readonly string[]
  logo?: { src: string; alt?: string } | "book" | false
  actions?: readonly LandingAction[]
  previews?: { desktop?: LandingPreview; mobile?: LandingPreview }
  /** Animate the hero panels above 760px on direct entry and reload. Defaults to false. */
  entrance?: boolean
}

const prepareEntrance = `<script>(() => {
  const hero = document.currentScript?.parentElement;
  const motion = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const navigation = performance.getEntriesByType("navigation")[0]?.type;
  if (!hero || !motion.matches || (navigation !== "navigate" && navigation !== "reload")) return;
  if (navigation === "navigate" && document.referrer && new URL(document.referrer).origin === location.origin) return;

  hero.setAttribute("data-landing-entering", "");
  const settle = () => hero.removeAttribute("data-landing-entering");
  addEventListener("pagehide", settle, { once: true });
  motion.addEventListener("change", settle, { once: true });
  hero.addEventListener("focusin", settle, { once: true });
  hero.addEventListener("animationend", (event) => {
    if (event.animationName !== "landing-island-entrance") return;
    const playing = hero.getAnimations({ subtree: true }).some((animation) =>
      animation.animationName === event.animationName && animation.playState !== "finished"
    );
    if (!playing) settle();
  });
})();</script>`

const arrow =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>'
const forward = arrow.replace("M7 17 17 7M7 7h10v10", "M4 12h15m-6-6 6 6-6 6")
const github =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8 .13c-4.42 0-8 3.6-8 8.07 0 3.57 2.3 6.58 5.47 7.65.4.08.55-.17.55-.39L6 13.96c-2.23.49-2.7-.95-2.7-.95-.36-.93-.89-1.18-.89-1.18-.73-.5.06-.5.06-.5.81.06 1.24.84 1.24.84.72 1.22 1.89.87 2.35.66.07-.52.28-.87.51-1.07-1.78-.21-3.64-.9-3.64-3.99 0-.88.31-1.6.82-2.17-.08-.2-.36-1.03.08-2.16 0 0 .67-.22 2.2.83A7.6 7.6 0 0 1 8 4c.68 0 1.36.09 2 .27 1.53-1.05 2.2-.83 2.2-.83.44 1.13.16 1.96.08 2.16.51.57.82 1.29.82 2.17 0 3.1-1.87 3.78-3.65 3.98.29.25.54.74.54 1.49v2.21c0 .22.15.47.55.39A8.05 8.05 0 0 0 16 8.2C16 3.73 12.42.13 8 .13"/></svg>'

const html = (text: string) =>
  text.replace(/[&<>"']/g, (char) =>
    char === "&"
      ? "&amp;"
      : char === "<"
        ? "&lt;"
        : char === ">"
          ? "&gt;"
          : char === '"'
            ? "&quot;"
            : "&#39;",
  )

function url(input: string, link = false) {
  if (/[\x00-\x20\\]/.test(input) || input.startsWith("//") || !input) {
    throw new TypeError("Landing URLs must be relative paths or HTTP(S) URLs.")
  }
  const protocol = new URL(input, "https://docs.invalid/").protocol
  if (protocol !== "https:" && protocol !== "http:" && !(link && protocol === "mailto:")) {
    throw new TypeError("Landing URLs must be relative paths or HTTP(S) URLs.")
  }
  return input
}

function previewImage(preview: LandingPreview, kind: "desktop" | "mobile") {
  const light = url(preview.src)
  const dark = preview.darkSrc ? url(preview.darkSrc) : light
  const cssUrl = (value: string) => `url("${value.replaceAll('"', "%22")}")`
  const style = `--landing-preview-light:${cssUrl(light)};--landing-preview-dark:${cssUrl(dark)}`
  return `<div class="landing-preview ${kind === "desktop" ? "landing-desktop-frame" : "landing-phone-screen"}" role="img" aria-label="${html(preview.alt)}" style="${html(style)}"></div>`
}

/**
 * Render one static Islands landing hero. Use with `@docs-sdk-dev/site/landing.css`.
 * Text is escaped; the result requires no hydration or framework-specific runtime.
 */
export function renderLandingHero(options: LandingHero): string {
  const { title, description, logo, actions, previews, entrance } = options
  if (options.layout !== undefined) return renderLayout(options, options.layout)
  const desktop = previews?.desktop
  const mobile = previews?.mobile
  const descriptionLines = typeof description === "string" ? [description] : description
  const intro = [
    logo &&
      typeof logo === "object" &&
      `<img class="landing-mark" src="${html(url(logo.src))}" width="58" height="58" alt="${html(logo.alt ?? "")}">`,
    `<h1>${html(title)}</h1>`,
    descriptionLines?.length &&
      `<p class="landing-tagline">${descriptionLines.map(html).join("<br>")}</p>`,
    actions?.length &&
      `<div class="landing-actions">${actions
        .map(
          (action, index) =>
            `<a class="${index === 0 ? "landing-primary" : "landing-secondary"}" href="${html(url(action.href, true))}">${action.icon === "github" ? github : ""}${html(action.label)}${action.icon === "arrow" ? forward : ""}</a>`,
        )
        .join("")}</div>`,
  ]
    .filter(Boolean)
    .join("")
  const panels = [
    `<div class="landing-intro landing-island">${intro}</div>`,
    desktop &&
      `<div class="landing-stage landing-stage-desktop landing-island">${previewImage(desktop, "desktop")}</div>`,
    mobile &&
      `<div class="landing-stage landing-stage-mobile landing-island"><div class="landing-phone">${previewImage(mobile, "mobile")}</div></div>`,
  ].filter(Boolean)
  return `<section class="landing-hero" aria-label="${html(title)}" data-landing-previews="${desktop && mobile ? "both" : desktop ? "desktop" : mobile ? "mobile" : "none"}">${entrance === true ? prepareEntrance : ""}${panels.join("")}</section>`
}

const symbols = {
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  cube: "m12 2 9.5 5.2v9.6L12 22l-9.5-5.2V7.2L12 2ZM2.5 7.2 12 12.5l9.5-5.3M12 12.5V22m-4.8-12.2 9.5-5.2",
  pen: "m4 16 13-13 4 4-13 13-5 1Z M14 6l4 4",
}

function symbol(icon: LandingAction["icon"]) {
  if (!icon || icon === "arrow") return ""
  if (icon === "github") return github
  if (typeof icon === "object") return image(icon)
  return forward.replace("M4 12h15m-6-6 6 6-6 6", symbols[icon])
}

function image(asset: { src: string; alt?: string; darkSrc?: string }) {
  const dark = asset.darkSrc
    ? `<source media="(prefers-color-scheme: dark)" srcset="${html(url(asset.darkSrc))}">`
    : ""
  return `<picture>${dark}<img src="${html(url(asset.src))}" alt="${html(asset.alt ?? "")}"></picture>`
}

function actionLink(action: LandingAction, index: number, row: boolean) {
  const { href, label, description, icon, indicator } = action
  const direction =
    indicator ?? (icon === "github" ? "external" : row || icon === "arrow" ? "forward" : "none")
  const suffix = direction === "external" ? arrow : direction === "forward" ? forward : ""
  const leading = symbol(icon)
  const style = row ? "row" : index === 0 ? "primary" : index === 1 ? "secondary" : "quiet"
  return `<a class="landing-link landing-link-${style}" data-direction="${html(direction)}" href="${html(url(href, true))}">${leading ? `<span class="landing-symbol" aria-hidden="true">${leading}</span>` : ""}<span>${html(label)}${row && description ? `<small>${html(description)}</small>` : ""}</span>${suffix}</a>`
}

function visualPanel({ visual = "silk", silk = {} }: LandingHero) {
  if (visual === "none") return ""
  if (typeof visual === "object")
    return `<div class="landing-art landing-island">${image(visual)}</div>`
  const {
    speed = 1,
    interactive = true,
    playLabel = "Play animation",
    pauseLabel = "Pause animation",
  } = silk
  if (!Number.isFinite(speed) || speed < 0)
    throw new RangeError("Expected a non-negative Silk speed.")
  return `<div class="landing-art landing-island landing-silk" data-speed="${Number(speed)}" data-interactive="${!!interactive}"><canvas aria-hidden="true"></canvas><button type="button" hidden data-play="${html(playLabel)}" data-pause="${html(pauseLabel)}"></button><script>${silkScript}</script></div>`
}

function renderLayout(options: LandingHero, layout: NonNullable<LandingHero["layout"]>) {
  if (!["mark", "poster", "index"].includes(layout)) throw new TypeError("Unknown landing layout.")
  const { title, description, logo = "book", actions = [], headline = [], height } = options
  const size = typeof height === "number" ? height + "px" : height
  if (size !== undefined && !/^(?:auto|\d+(?:\.\d+)?(?:px|rem|svh))$/.test(size))
    throw new TypeError("Invalid landing height.")
  const mark = logo
    ? `<div class="landing-emblem"><span>${logo === "book" ? symbol("book") : image(logo)}</span></div>`
    : ""
  const copy = description
    ? `<p class="landing-summary">${(typeof description === "string" ? [description] : description).map(html).join("<br>")}</p>`
    : ""
  const links = actions.map((action, i) => actionLink(action, i, layout === "index"))
  const buttons = links.length
    ? `<div class="landing-buttons">${links.slice(0, 2).join("")}</div>`
    : ""
  const more = links.length > 2 ? `<div class="landing-more">${links.slice(2).join("")}</div>` : ""
  const name = html(title)
  const heading = `<h1>${name}</h1>`
  let intro: string
  if (layout === "index") {
    const directory = links.length
      ? `<nav class="landing-directory landing-island" aria-label="${name}">${links.join("")}</nav>`
      : ""
    intro = `<div class="landing-cover landing-island">${mark}<div>${heading}${copy}</div></div>${directory}`
  } else if (layout === "poster") {
    const lines = headline
      .map((line, i) => (i === headline.length - 1 ? `<em>${html(line)}</em>` : html(line)))
      .join("<br>")
    intro = `<div class="landing-poster landing-island"><div class="landing-mast"><div>${mark}${lines ? name : ""}</div>${more}</div>${lines ? `<h1>${lines}</h1>` : heading}<div>${copy}${buttons}</div></div>`
  } else {
    intro = `<div class="landing-center landing-island">${mark}${heading}${copy}${buttons}${more}</div>`
  }
  const art = visualPanel(options)
  return `<section class="landing-hero landing-composition" data-layout="${layout}"${size ? ` style="--docs-landing-height:${html(size)}"` : ""} aria-label="${name}"><div class="landing-content">${intro}</div>${art}</section>`
}
