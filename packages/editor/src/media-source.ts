export type ImageTarget = {
  line: number
  range: readonly [number, number]
  alt: string
  altEnd: number
  title: string
  titleStart: number
}

export function writeImage(source: string, target: ImageTarget, alt: string, title: string) {
  if (alt === target.alt && title === target.title) return
  const raw = source.slice(...target.range)
  const label =
    alt === target.alt ? raw.slice(2, target.altEnd) : alt.replace(/[\\*_[\]<>{}~&\x60]/g, "\\$&")
  const suffix =
    title === target.title
      ? raw.slice(target.titleStart)
      : title
        ? ' "' + title.replace(/["\\&{}]/g, "\\$&") + '")'
        : ")"
  return "![" + label + raw.slice(target.altEnd, target.titleStart) + suffix
}
