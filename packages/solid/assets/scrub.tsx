import { createSignal, Show } from "solid-js"
import { render } from "@solidjs/web"
import { Slider, SliderControl, SliderTrack, SliderThumb } from "@ui-sdk/solid/slider"
import { fragment } from "./fragment.ts"

function excerpt(anchor: HTMLAnchorElement) {
  const heading = document.getElementById(fragment(anchor.hash))
  if (!heading) return
  const section = heading.tagName === "SECTION"
  const content = section ? [...heading.children] : []
  if (!section) {
    for (let cursor = heading.nextElementSibling; cursor && !cursor.matches("h1,h2,h3,h4,h5,h6"); cursor = cursor.nextElementSibling)
      content.push(cursor)
  }
  const code = content.map(node => node.querySelector("pre > code")).find(Boolean)
  const prose = content.find(node => node.matches("p")) ?? content.map(node => node.querySelector("p")).find(Boolean)
  const text = (code ?? prose)?.textContent?.trim() ?? ""
  if (!text) return
  return { title: anchor.textContent ?? "", code: !!code, text: text.length > 220 ? text.slice(0, 217).trimEnd() + "…" : text }
}

export function mount(host: HTMLElement, signal: AbortSignal) {
  const index = host.closest(".scrub-index")
  const track = index?.querySelector<HTMLElement>(".scrub-scroll")
  const previewHost = index?.querySelector<HTMLElement>("[data-scrub-preview]")
  const nav = index?.querySelector("nav")
  if (!track || !previewHost || !nav) return
  const links = [...nav.querySelectorAll<HTMLAnchorElement>("a[href^='#']")]
  if (links.length < 2) return
  const label = host.dataset.scrubSlider
  const activeIndex = () => Math.max(0, links.findIndex(link => link.getAttribute("aria-current") === "location"))
  const [value, setValue] = createSignal(activeIndex())
  const [preview, setPreview] = createSignal<ReturnType<typeof excerpt>>()
  let pending = false

  function showPreview(link: HTMLAnchorElement) {
    const chapter = link.getBoundingClientRect()
    const card = previewHost!.getBoundingClientRect()
    const pointer = chapter.left + chapter.width / 2 - card.left
    previewHost!.toggleAttribute("data-scrub-pointed", pointer > 17 && pointer < card.width - 17)
    previewHost!.style.setProperty("--scrub-preview-pointer", `${pointer - 7}px`)
    setPreview(excerpt(link))
  }
  const sync = () => {
    if (pending) return
    const current = activeIndex()
    setValue(current)
    const item = links[current]!
    const screen = track.getBoundingClientRect()
    const cell = item.getBoundingClientRect()
    if (cell.left < screen.left || cell.right > screen.right)
      item.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" })
  }
  function commit(next: number) {
    pending = false
    setPreview(undefined)
    const hash = links[next]?.hash
    if (hash && hash !== location.hash) location.hash = hash
    else if (hash) document.getElementById(fragment(hash))?.scrollIntoView()
  }
  const observer = new MutationObserver(sync)
  observer.observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] })
  for (const link of links) {
    link.addEventListener("pointerenter", event => {
      if (!pending && event.pointerType !== "touch" && !link.hasAttribute("aria-current")) showPreview(link)
    }, { signal })
    link.addEventListener("pointerleave", () => { if (!pending) setPreview(undefined) }, { signal })
    link.addEventListener("click", () => setPreview(undefined), { signal })
  }
  host.addEventListener("pointercancel", () => {
    pending = false
    setPreview(undefined)
    sync()
  }, { signal })
  const disposePreview = render(() => <Show when={preview()}>{item => <div class="scrub-excerpt" aria-hidden="true">
    <strong>{item().title}</strong>
    {item().code ? <pre>{item().text}</pre> : <p>{item().text}</p>}
  </div>}</Show>, previewHost)
  const disposeSlider = render(() => <Slider<number> value={value()} min={0} max={links.length - 1} step={1}
    format={position => links[position]?.textContent ?? ""}
    onValueChange={(next, details) => {
      setValue(next)
      if (details.source === "agent") commit(next)
      else {
        pending = true
        showPreview(links[next]!)
      }
    }} onValueCommit={next => { if (pending) commit(next) }}>
    <SliderControl>
      <SliderTrack>
        <SliderThumb aria-label={label} />
      </SliderTrack>
    </SliderControl>
  </Slider>, host)
  host.hidden = false
  signal.addEventListener("abort", () => {
    observer.disconnect()
    disposePreview()
    disposeSlider()
    host.hidden = true
  }, { once: true })
}
