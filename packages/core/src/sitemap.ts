/** Serialize the public canonical URLs selected by the host, preserving their order. */
export function sitemapXml(
  entries: readonly {
    url: string
    alternates?: readonly { locale: string; url: string }[]
  }[],
): string {
  const escape = (text: string) =>
    text
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  const namespace = entries.some((entry) => entry.alternates?.length)
    ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"'
    : ""
  const urls = entries.map((entry) => {
    const links = (entry.alternates ?? []).map(
      (link) =>
        `<xhtml:link rel="alternate" hreflang="${escape(link.locale)}" href="${escape(link.url)}"/>`,
    )
    return `  <url><loc>${escape(entry.url)}</loc>${links.join("")}</url>`
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${namespace}>`,
    ...urls,
    "</urlset>",
    "",
  ].join("\n")
}
