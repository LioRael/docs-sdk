import { defineSource } from "@docs-sdk-dev/core/sources"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"
import { openGitSource, type GitSourceLock } from "@docs-sdk-dev/node/git-source"

/** The project owns its JSON lock. The upstream team owns the Markdown behind the mounted fragment. */
export function gitHelpSource(cache: string, lockPath: string, file: string) {
  return defineSource({
    sourceId: "upstream-help",
    implementationRevision: "1",
    async load({ read }) {
      const lock = JSON.parse((await read(lockPath)).text) as GitSourceLock
      const mount = openGitSource(cache, lock)
      const markdown = await mount.read(file)
      return {
        facts: [
          {
            id: "fragment:upstream-help",
            type: "fragment",
            data: parseContentMarkdown(markdown.text).content,
            provenance: [mount.provenance(file)],
          },
        ],
      }
    },
  })
}
