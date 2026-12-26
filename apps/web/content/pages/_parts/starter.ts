import { docsStarterManifest } from "@docs-sdk-dev/cli/project-guide"

// Keep both downloads aligned with the CLI release. No draft may replace the manifest or write outside the project.
export async function projectArchive(
  name: string,
  files: Readonly<Record<string, string>>,
  readme: string,
) {
  const { zipSync, strToU8 } = await import("fflate")
  const entries: Record<string, Uint8Array> = {}
  for (const [path, body] of Object.entries(files)) {
    if (
      !/^(?:content\/pages\/(?:[a-z0-9-]+\/)*[a-z0-9-]+(?:\.[a-z]+)+|playground\.json|tutorial\.md)$/.test(
        path,
      )
    )
      throw new Error("Unexpected project file " + path)
    entries[path] = strToU8(body)
  }
  const manifest = docsStarterManifest(name)
  return zipSync({
    "package.json": strToU8(JSON.stringify(manifest, null, 2) + "\n"),
    "README.md": strToU8(
      "# " +
        name +
        "\n\nNode.js `" +
        manifest.engines.node +
        "`\n\n```sh\nnpm install\nnpm run dev\n```\n\n" +
        readme +
        "\n",
    ),
    ...entries,
  })
}
