import { ParseError, renderToString } from "katex"

/** Invalid TeX keeps the original, escaped code fence on the published page. */
export default function renderMath(tex: string) {
  try {
    return renderToString(tex, {
      output: "mathml",
      displayMode: true,
      trust: false,
      strict: "error",
      maxSize: 20,
    })
  } catch (error) {
    if (error instanceof ParseError) return null
    throw error
  }
}
