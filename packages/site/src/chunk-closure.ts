export interface StaticChunk {
  file: string
  imports?: readonly string[]
  css?: readonly string[]
  assets?: readonly string[]
}

export function staticChunkClosure(
  entries: readonly string[],
  chunks: Readonly<Record<string, StaticChunk>>,
  options?: {
    exclude?: ReadonlySet<string>
    dynamicImports?: (key: string) => readonly string[] | undefined
  },
) {
  const modules = new Set<string>()
  const styles = new Set<string>()
  const assets = new Set<string>()
  const visited = new Set<string>()
  function visit(key: string) {
    if (visited.has(key) || options?.exclude?.has(key) || !Object.hasOwn(chunks, key)) return
    visited.add(key)
    const chunk = chunks[key]!
    for (const dependency of chunk.imports ?? []) visit(dependency)
    modules.add(chunk.file)
    for (const file of chunk.css ?? []) styles.add(file)
    for (const file of chunk.assets ?? []) assets.add(file)
    for (const dependency of options?.dynamicImports?.(key) ?? []) visit(dependency)
  }
  for (const entry of entries) visit(entry)
  return { modules: [...modules], css: [...styles], assets: [...assets] }
}
