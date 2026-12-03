import { parseContentMarkdown } from "@docs-sdk-dev/core/content"
import { type ContentProvider } from "@docs-sdk-dev/core"
import { openGitSource, type GitSourceLock } from "@docs-sdk-dev/cli/git-source"

/** The project owns its JSON lock. The upstream team owns the Markdown behind the mounted fragment. */
export function gitHelpProvider(cache: string, lockPath: string, file: string): ContentProvider {
  return {
    id: "upstream-help",
    revision: "1",
    async collect(read) {
      const lock: GitSourceLock = JSON.parse((await read(lockPath)).text)
      const mount = openGitSource(cache, lock)
      const markdown = await mount.read(file)
      return {
        entities: [
          {
            id: "fragment:upstream-help",
            type: "fragment",
            data: parseContentMarkdown(markdown.text).content,
            provenance: [mount.provenance(file)],
          },
        ],
      }
    },
  }
}
