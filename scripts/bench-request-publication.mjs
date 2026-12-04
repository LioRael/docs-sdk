import { performance } from "node:perf_hooks"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"

const checkouts = process.argv.slice(2).map((path) => resolve(path))
if (checkouts.length !== 2)
  throw new Error(
    "Pass the baseline and candidate workspace paths after building packages in both.",
  )
const implementations = await Promise.all(
  checkouts.map(async (checkout) => {
    const { createWebPublicationView } = await import(
      pathToFileURL(checkout + "/packages/node/dist/web-publication-reader.js")
    )
    return createWebPublicationView
  }),
)
const { documentKey } = await import(pathToFileURL(checkouts[1] + "/packages/reader/dist/index.js"))
const count = 300
const documents = Array.from({ length: count }, (_, n) => {
  const scope = "guide"
  const id = "topic-" + n
  const route = `/${scope}/${id}/`
  const identity = { scope, id, dimensions: {} }
  const provenance = [{ source: `content/${id}.md`, revision: "fixture" }]
  return {
    identity,
    key: documentKey(identity),
    route,
    title: "Reference item " + n,
    mode: "markdown",
    provenance,
    omitted: [],
    sections: Array.from({ length: 4 }, (_, s) => ({
      id: "section-" + s,
      title: "Guide section " + s,
      artifacts: [
        {
          markdown:
            "The release guide covers configuration, routing, reading modes, and package installation by platform.",
          html: "<p>Release guide</p>",
          provenance,
        },
      ],
    })),
  }
})
const view = {
  documents,
  redirects: [],
  entities: [],
  relations: [],
  siteAllowed: true,
  allowsAsset: () => true,
}
let check = 0
for (const mode of ["metadata-only", "read-documents", "materialized"]) {
  // Alternating order reduces drift between the compared implementations.
  const measurements = implementations.map(() => [])
  for (let run = 0; run < 22; run++) {
    for (const index of run % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now()
      const projected = implementations[index](view, "r1")
      check += projected.manifest.documents[0].title.length
      if (mode !== "metadata-only") check += projected.documents.length
      if (mode === "materialized")
        check += projected.search.entries.length + projected.semantic.entities.length
      const elapsed = performance.now() - start
      if (run >= 4) measurements[index].push(elapsed)
    }
  }
  console.log(
    JSON.stringify({
      mode,
      count,
      sections: count * 4,
      measured: measurements[0].length,
      milliseconds: measurements.map((samples, index) => {
        const sorted = samples.sort((a, b) => a - b)
        const percentile = (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(2)
        return {
          checkout: checkouts[index],
          min: percentile(1 / sorted.length),
          median: percentile(0.5),
          p95: percentile(0.95),
          max: percentile(1),
        }
      }),
      check,
    }),
  )
}
