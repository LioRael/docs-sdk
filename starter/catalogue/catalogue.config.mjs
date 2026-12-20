export const title = "Resource Catalogue"

// Remove a dimension to hide its picker and stop validating its Markdown field.
// Set dimensions to {} for a directory without filters.
export const dimensions = {
  category: {
    label: "Category",
    field: "category",
    required: true,
    values: { libraries: "Libraries", tools: "Tools" },
  },
  framework: {
    label: "Framework",
    field: "frameworks",
    multiple: true,
    values: { react: "React", solid: "Solid", vue: "Vue" },
  },
}

// Use a single-value dimension, or null for an alphabetical list.
export const groupBy = "category"
