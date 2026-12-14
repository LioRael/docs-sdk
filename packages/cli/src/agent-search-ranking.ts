import type { SearchEntry } from "@docs-sdk-dev/reader/search"

// Keep config/content paths intact for intent such as content/value.json. Ordinary prose,
// package names and JS product names (Next.js) continue through the existing word ranking.
function fileReferences(text: string) {
  const matches = text.match(
    /(?<![\p{L}\p{N}_.@/-])(?:[\p{L}\p{N}_@.-]+\/)*[\p{L}\p{N}_@-][\p{L}\p{N}_@.-]*\.(?:jsonc?|ya?ml|toml|mdx?)(?![\p{L}\p{N}_@/-]|\.[\p{L}\p{N}_@-])/giu,
  )
  return matches
    ? [...new Set(matches.map((match) => match.toLowerCase().replace(/^\.\//, "")))]
    : []
}

const diagnosticHeading = /^DOCS_[A-Z0-9_]+$/

function retrievalIntent(text: string) {
  const codes = new Set(text.toUpperCase().match(/\bDOCS_[A-Z0-9_]+\b/g))
  const asksHow = /\bhow\s+(?:(?:do|can|should)\s+(?:i|we|you)|to)\b|如何|怎么|怎样/iu
  const hasFault =
    /\b(?:errors?|fail(?:s|ed|ing|ure)?|invalid|mismatch(?:ed)?|reject(?:ed|s|ion)?|troubleshoot(?:ing)?|fix|recover(?:y)?|missing|broken|cannot|can't)\b|报错|错误|失败|不匹配|无效|拒绝|排查|修复|出错|无法|不能|缺失|不是有效|怎么修|如何修/iu
  return { codes, howTo: !codes.size && asksHow.test(text) && !hasFault.test(text) }
}

/** Agent-only ranking; not part of the browser's search code. */
export function agentSearchRanking(query: string) {
  const files = fileReferences(query)
  const intent = retrievalIntent(query)
  if (!files.length && !intent.howTo && !intent.codes.size) return
  return (entry: SearchEntry, score: number): [number, number] => {
    if (files.length) {
      const preview = `${entry.title} ${entry.heading ?? ""} ${entry.snippet}`.toLowerCase()
      const observed = files.some((file) => preview.includes(file)) ? fileReferences(preview) : []
      if (
        files.some((file) =>
          observed.some((target) => target === file || target.endsWith(`/${file}`)),
        )
      )
        score += 4
    }
    const heading = entry.heading
    if (!heading || !diagnosticHeading.test(heading)) return [score, 0]
    return [intent.howTo ? score * 0.45 : score, intent.codes.has(heading) ? 1 : 0]
  }
}
