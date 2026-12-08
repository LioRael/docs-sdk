import type { DefaultTreeAdapterTypes as Html } from "parse5"
import { find, html as htmlSchema, svg as svgSchema } from "property-information"

export function contentProperties(node: Html.Element) {
  const schema = node.namespaceURI === "http://www.w3.org/2000/svg" ? svgSchema : htmlSchema
  const props: Record<string, unknown> = {}
  for (const attr of node.attrs) {
    const name = attr.prefix ? attr.prefix + ":" + attr.name : attr.name
    if (/^(?:aria|data)-/.test(name)) {
      props[name] = attr.value
      continue
    }
    const { property, boolean, overloadedBoolean } = find(schema, name)
    if (property === "style" || /^on/i.test(property)) continue
    props[property] = boolean || (overloadedBoolean && !attr.value) ? true : attr.value
  }
  return props
}
