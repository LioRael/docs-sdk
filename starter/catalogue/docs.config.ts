import { defineDimensions } from "@docs-sdk-dev/core";
import { filters, title } from "./catalogue.config.mjs";

export default {
  site: { title, description: "Browse the resource catalogue." },
  scopes: {
    resources: {
      dimensions: defineDimensions(
        Object.fromEntries(
          Object.entries(filters).map(([key, labels]) => [
            key,
            {
              kind: "preference",
              label: key === "category" ? "Category" : "Framework",
              values: ["all", ...Object.keys(labels)],
              default: "all",
              presentation: { valueLabels: { all: "All", ...labels } },
            },
          ]),
        ),
      ),
    },
  },
};
