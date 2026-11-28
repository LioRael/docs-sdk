/** Interface text of the default site, per locale. `{query}` and `{name}` are filled in where they appear. */
export const englishLabels = {
  skipToContent: "Skip to content",
  primaryNavigation: "Primary",
  documentationNavigation: "Documentation",
  editions: "Editions",
  editionVersion: "Version",
  editionLocale: "Language",
  editionUnavailable: "{value} (unavailable)",
  editionFallback: "{value} (in {target})",
  allEditions: "All editions",
  onThisPage: "On this page",
  readAsMarkdown: "Read as Markdown ↗",
  manifest: "Manifest ↗",
  forAgents: "For agents",
  pageAsMarkdown: "This page in Markdown",
  editPage: "Edit this page ↗",
  pagination: "Pages",
  previousPage: "Previous",
  nextPage: "Next",
  appearance: "Appearance", systemTheme: "System", lightTheme: "Light", darkTheme: "Dark",
  search: "Search",
  searchTitle: "Documentation search",
  searchQuery: "Search query",
  searchPlaceholder: "Search this edition…",
  searchHint: "Type a question or a name.",
  searchNoResults: "No sections match “{query}”.",
  searchFailed: "Search is unavailable. Close and try again.",
  runExample: "Run example",
  runExampleNamed: "Run {name} example",
  exampleLoading: "Loading example…",
  exampleFailed: "Example could not load. Close and reopen to retry.",
  diagramSource: "Diagram source",
  copyCode: "Copy",
  copied: "Copied",
  copyFailed: "Copy failed",
  props: "Props",
  resetProps: "Reset props",
  table: "Table",
  menu: "Menu",
}
export type Labels = typeof englishLabels

const builtIn: Record<string, Labels> = {
  en: englishLabels,
  fr: {
    skipToContent: "Aller au contenu",
    primaryNavigation: "Principale",
    documentationNavigation: "Documentation",
    editions: "Éditions",
    editionVersion: "Version",
    editionLocale: "Langue",
    editionUnavailable: "{value} (indisponible)",
    editionFallback: "{value} (en {target})",
    allEditions: "Toutes les éditions",
    onThisPage: "Sur cette page",
    readAsMarkdown: "Lire en Markdown ↗",
    manifest: "Manifeste ↗",
    forAgents: "Pour les agents",
    pageAsMarkdown: "Cette page en Markdown",
    editPage: "Modifier cette page ↗",
    pagination: "Pages",
    previousPage: "Précédent",
    nextPage: "Suivant",
    appearance: "Apparence", systemTheme: "Système", lightTheme: "Clair", darkTheme: "Sombre",
    search: "Rechercher",
    searchTitle: "Recherche dans la documentation",
    searchQuery: "Requête de recherche",
    searchPlaceholder: "Rechercher dans cette édition…",
    searchHint: "Saisissez une question ou un nom.",
    searchNoResults: "Aucune section ne correspond à « {query} ».",
    searchFailed: "La recherche est indisponible. Fermez puis réessayez.",
    runExample: "Lancer l’exemple",
    runExampleNamed: "Lancer l’exemple {name}",
    exampleLoading: "Chargement de l’exemple…",
    exampleFailed: "L’exemple n’a pas pu être chargé. Fermez puis rouvrez pour réessayer.",
    diagramSource: "Source du diagramme",
    copyCode: "Copier",
    copied: "Copié",
    copyFailed: "Échec de la copie",
    props: "Propriétés",
    resetProps: "Rétablir les propriétés",
    table: "Tableau",
    menu: "Menu",
  },
}

/**
 * Labels for a locale: the project's overrides for it, then the built-in labels for its language (English and French
 * ship), then English. Unknown keys and non-text values are configuration errors.
 */
export function labelsFor(locale: string, overrides: Record<string, Partial<Record<string, unknown>>> = {}): Labels {
  for (const [key, values] of Object.entries(overrides)) for (const [name, value] of Object.entries(values ?? {})) {
    if (!(name in englishLabels)) throw new Error(`site.labels.${key}.${name} is not a label. Labels: ${Object.keys(englishLabels).join(", ")}.`)
    if (typeof value !== "string" || !value.trim()) throw new Error(`site.labels.${key}.${name} must be non-empty text.`)
  }
  const language = locale.split("-")[0]!
  return { ...englishLabels, ...builtIn[language], ...builtIn[locale], ...overrides[language], ...overrides[locale] } as Labels
}

export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)

/** The labels the browser needs, embedded on each page so search and examples speak the page's language. */
export const clientLabelKeys = ["appearance", "systemTheme", "darkTheme", "lightTheme", "search", "searchTitle", "searchQuery", "searchPlaceholder", "searchHint", "searchNoResults",
  "searchFailed", "runExample", "runExampleNamed", "exampleLoading", "exampleFailed", "diagramSource", "copyCode", "copied", "copyFailed", "props", "resetProps"] as const
export type ClientLabels = Pick<Labels, typeof clientLabelKeys[number]>
export function readClientLabels(): ClientLabels {
  try {
    return { ...englishLabels, ...JSON.parse(document.body.dataset.docsLabels ?? "{}") }
  } catch {
    return englishLabels
  }
}
