import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { Slider, SliderControl, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider"

function targetFor(hash: string, layout: Element) {
  let id: string
  try {
    id = decodeURIComponent(hash.slice(1))
  } catch {
    return null
  }
  return layout.querySelector("#" + CSS.escape(id))
}

function excerpt(link: HTMLAnchorElement, layout: Element) {
  const target = targetFor(link.hash, layout)
  if (!target) return ""
  let text = target.matches("section") ? target.querySelector("p, pre")?.textContent : ""
  for (
    let next = target.nextElementSibling;
    next && !text && !next.matches("section,h1,h2,h3,h4,h5,h6");
    next = next.nextElementSibling
  ) {
    text = (next.matches("p, pre") ? next : next.querySelector("p, pre"))?.textContent
  }
  return text?.trim().slice(0, 220) ?? ""
}

/** Attach to the mounted layout and abort when the host replaces it. */
export function mountTheme(root: ParentNode, signal: AbortSignal) {
  if (signal.aborted) return
  for (const panel of root.querySelectorAll(".scrub-console")) {
    const control = panel.querySelector<HTMLElement>(".scrub-control")
    const links = [
      ...panel.querySelectorAll<HTMLAnchorElement>('.scrub-chapters a[href*="#"]'),
    ].filter(
      (link) =>
        link.hash.length > 1 &&
        link.origin === location.origin &&
        link.pathname === location.pathname &&
        link.search === location.search,
    )
    if (!control || !control.hidden || links.length < 2) continue
    const layout = panel.closest(".reading-scrub")!
    const active = () => {
      const index = links.findIndex((link) => link.getAttribute("aria-current") === "location")
      return index >= 0
        ? index
        : Math.max(
            0,
            links.findIndex((link) => link.hash === location.hash),
          )
    }
    const [value, setValue] = createSignal(active())
    const title = (index: number) => links[index]?.textContent?.trim() ?? ""
    const [preview, setPreview] = createSignal("")
    let dragging = false
    const sync = () => {
      if (!dragging) setValue(active())
    }
    const select = (index: number) => {
      dragging = false
      setPreview("")
      setValue(index)
      const hash = links[index]?.hash
      if (hash && location.hash !== hash) location.hash = hash
      else if (hash) targetFor(hash, layout)?.scrollIntoView()
    }
    const dispose = render(
      () => (
        <>
          <Slider<number>
            value={value()}
            min={0}
            max={links.length - 1}
            step={1}
            format={title}
            onValueChange={(next, details) => {
              if (details.source === "agent") select(next)
              else {
                dragging = true
                setValue(next)
                setPreview(excerpt(links[next]!, layout))
              }
            }}
            onValueCommit={select}
          >
            <SliderControl>
              <SliderTrack>
                <SliderThumb aria-label={control.dataset.label} />
              </SliderTrack>
            </SliderControl>
          </Slider>
          <output>{title(value())}</output>
          {preview() && <p class="scrub-preview">{preview()}</p>}
        </>
      ),
      control,
    )
    control.addEventListener(
      "pointercancel",
      () => {
        dragging = false
        setPreview("")
        sync()
      },
      { signal },
    )
    const observer = new MutationObserver(sync)
    observer.observe(panel, { subtree: true, attributes: true, attributeFilter: ["aria-current"] })
    window.addEventListener("hashchange", sync, { signal })
    control.hidden = false
    signal.addEventListener(
      "abort",
      () => {
        observer.disconnect()
        dispose()
        control.hidden = true
      },
      { once: true },
    )
  }
}
