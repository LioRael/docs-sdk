import { defineNavigation, nav } from "@docs-sdk-dev/core"
import { schema } from "@docs-sdk-dev/core"
import { content, defineContentType, defineExtension } from "@docs-sdk-dev/core/extensions"

const fields = schema.object({ label: schema.string() })
const measurement = defineContentType({
  id: "field/measurement", name: "measurement", kind: "block", version: 2, mdx: "Measurement", schema: fields,
  migrations: new Map([[1, old => ({ label: old.title })]]),
  fallback: data => data.label,
  outline: data => [
    { block: 0, anchor: "measurement", title: "Measurement: " + data.label, level: 3 },
    { block: 1, anchor: "verification", title: "Verified field notes", kind: "verification", level: 4, parent: "measurement" },
  ],
  project: data => [content.paragraph(data.label), content.paragraph("Verified in the field.")],
})
const note = defineContentType({
  id: "field/note", name: "note", kind: "container", version: 1, mdx: "FieldNote", schema: fields,
  fallback: data => data.label,
  outline: data => ({ title: "Field: " + data.label }),
  project: (data, children) => [content.heading(data.label), ...children],
})
const observed = defineContentType({
  id: "field/observed", name: "observed", kind: "inline", version: 1, mdx: "Observed", schema: schema.object({}),
  project: () => ({ type: "strong" }),
})
export default defineExtension({ id: "field-notes", version: "1.0.0",
  navigation: { views: { "field/navigation": defineNavigation([nav.link("Field notes", "https://example.test/field-notes")]) } },
  themeLabels: [{ locale: "fr", labels: { onThisPage: "Sommaire fourni par le paquet" } }],
  outlines: [{ id: "field/evidence", include: ["field/measurement", "verification"] }], contentTypes: [measurement, note, observed] })
