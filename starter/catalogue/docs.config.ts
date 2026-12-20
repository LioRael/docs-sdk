import { defineDimensions } from "@docs-sdk-dev/core"
import { dimensions, title } from "./catalogue.config.mjs"

const facets = Object.entries(dimensions)
export default {
  site: { title, description: "Browse the resource catalogue." },
  ...(facets.length
    ? {
        scopes: {
          resources: {
            dimensions: defineDimensions(
              Object.fromEntries(
                facets.map(([key, { label, values }]) => [
                  key,
                  {
                    kind: "preference",
                    label,
                    values: ["all", ...Object.keys(values)],
                    default: "all",
                    presentation: { valueLabels: { all: "All", ...values } },
                  },
                ]),
              ),
            ),
          },
        },
      }
    : {}),
}
