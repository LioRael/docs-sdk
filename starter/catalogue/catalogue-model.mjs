import { dimensions, groupBy } from "./catalogue.config.mjs"

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true })
const own = (object, key) => typeof key === "string" && Object.hasOwn(object, key)
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function createCatalogueModel(definitions, groupKey) {
  const facets = Object.entries(definitions)
  const fields = new Set(["id", "title", "description", "website"])
  for (const [key, facet] of facets) {
    if (!slug.test(key) || !facet.label || !slug.test(facet.field) || fields.has(facet.field)) {
      throw new Error(`Invalid dimension configuration: ${key}`)
    }
    fields.add(facet.field)
    const choices = Object.keys(facet.values)
    if (!choices.length || choices.includes("all") || choices.some((value) => !slug.test(value))) {
      throw new Error(`Configure valid dimension values for ${key}; "all" is reserved.`)
    }
  }

  const grouping = own(definitions, groupKey) ? definitions[groupKey] : undefined
  if (grouping?.multiple) throw new Error("Group by a single-value dimension.")

  const labelsFor = (entry, key, facet) => entry.facets[key].map((value) => facet.values[value])

  return {
    facets,
    configured: facets.length > 0,
    readFacets(data, invalid) {
      return Object.fromEntries(
        facets.map(([key, facet]) => {
          const value = own(data, facet.field) ? data[facet.field] : undefined
          if (value === undefined && !facet.required) return [key, []]
          if (facet.multiple ? !Array.isArray(value) : typeof value !== "string")
            invalid(facet.field)
          const values = facet.multiple ? value : [value]
          if (
            (facet.required && !values.length) ||
            values.some((v) => !own(facet.values, v)) ||
            new Set(values).size !== values.length
          )
            invalid(facet.field)
          return [key, values]
        }),
      )
    },
    select(params) {
      return Object.fromEntries(
        facets.map(([key, facet]) => [key, own(facet.values, params[key]) ? params[key] : "all"]),
      )
    },
    matches(entry, selected) {
      return facets.every(
        ([key]) => selected[key] === "all" || entry.facets[key].includes(selected[key]),
      )
    },
    sort(entries) {
      return entries.toSorted(
        (a, b) => collator.compare(a.title, b.title) || a.id.localeCompare(b.id, "en"),
      )
    },
    groups(entries) {
      if (!entries.length) return []
      if (!grouping) return [{ id: null, label: null, entries }]
      const known = Object.entries(grouping.values)
        .map(([id, label]) => ({
          id: `group-${id}`,
          label,
          entries: entries.filter((entry) => entry.facets[groupKey][0] === id),
        }))
        .filter((group) => group.entries.length)
      const ungrouped = entries.filter((entry) => !entry.facets[groupKey].length)
      if (ungrouped.length) known.push({ id: "other-items", label: "Other", entries: ungrouped })
      return known
    },
    labels(entry) {
      return facets
        .filter(([key]) => key !== groupKey || !grouping)
        .flatMap(([key, facet]) => labelsFor(entry, key, facet))
    },
    detailTags(entry) {
      return facets
        .map(([key, facet]) => ({
          key: `catalogue-${key}`,
          label: facet.label,
          values: labelsFor(entry, key, facet),
        }))
        .filter(({ values }) => values.length)
    },
  }
}

export const catalogue = createCatalogueModel(dimensions, groupBy)
