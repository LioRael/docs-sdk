import { readFile } from "node:fs/promises"

const publication = "./.docs-sdk/next-publication.json"
const config = {
  outputFileTracingIncludes: { "/**": [publication] },
  async redirects() {
    const { manifest } = JSON.parse(await readFile(publication, "utf8"))
    return (manifest.redirects ?? []).map(({ from, to }) => ({
      source: from.replace(/\/$/, "") || "/", destination: to, permanent: true,
    }))
  },
}

export default config
