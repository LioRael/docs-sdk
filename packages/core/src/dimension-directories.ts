/** Separate semantic directories from the edition selectors shared by pages and data files. */
export function dimensionDirectories(parts: readonly string[], fail: (message: string) => never) {
  const context: Record<string, string> = {}
  const directories: string[] = []
  for (const part of parts) {
    if (!part.startsWith("@")) {
      directories.push(part)
      continue
    }
    const match = /^@([a-z0-9]+(?:[.-][a-z0-9]+)*)=([a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*)$/.exec(part)
    if (!match) fail(`${part} is not an edition folder; write @name=value, such as @locale=fr.`)
    const [, name, value] = match
    if (Object.hasOwn(context, name!)) fail(`The path names ${name} twice.`)
    context[name!] = value!
  }
  return { directories, context }
}
