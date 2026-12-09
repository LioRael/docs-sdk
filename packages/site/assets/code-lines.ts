export const encode = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

export function numberCodeLines(html: string) {
  const lines = html.replace(/\n$/, "").split("\n")
  const code = lines
    .map((line, index) => `<span aria-hidden="true" data-docs-line="${index + 1}"></span>${line}`)
    .join("\n")
  return { code: code + (html.endsWith("\n") ? "\n" : ""), digits: String(lines.length).length }
}
