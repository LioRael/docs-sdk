import { englishEditionText, type EditionText } from "@docs-sdk-dev/core/reader"

/** Interface text of the default site, per locale. `{query}` and `{name}` are filled in where they appear. */
export const englishLabels = {
  skipToContent: "Skip to content",
  primaryNavigation: "Primary",
  productNavigation: "{name} product",
  documentationNavigation: "Documentation",
  editions: "Editions",
  editionVersion: "Version",
  editionLocale: "Language",
  editionUnavailable: "{value} (unavailable)",
  editionFallback: "{value} (in {target})",
  allEditions: "All editions",
  onThisPage: "On this page",
  backToTop: "Scroll to top",
  toggleSidebar: "Toggle sidebar",
  closeSidebar: "Close sidebar",
  documentationSections: "Documentation sections",
  breadcrumb: "Breadcrumb",
  readAsMarkdown: "Read as Markdown ↗",
  openAsMarkdown: "Open as Markdown",
  announcement: "Announcement",
  enlargeImage: "Enlarge image",
  closeImage: "Close image",
  dismissBanner: "Dismiss announcement",
  copyPage: "Copy page",
  openInChatGpt: "Open in ChatGPT",
  openInClaude: "Open in Claude",
  viewAsMarkdown: "View as Markdown",
  agentIndex: "Agent index",
  manifest: "Manifest ↗",
  forAgents: "For agents",
  pageAsMarkdown: "This page in Markdown",
  editPage: "Edit this page ↗",
  pagination: "Pages",
  previousPage: "Previous",
  nextPage: "Next",
  appearance: "Appearance",
  systemTheme: "System",
  lightTheme: "Light",
  darkTheme: "Dark",
  search: "Search",
  searchDocs: "Search the docs",
  quickstart: "Quickstart",
  closeSearch: "Close search",
  clearSearch: "Clear search",
  searchTitle: "Documentation search",
  searchQuery: "Search query",
  searchLanguage: "Search language",
  searchPlaceholder: "Search this edition…",
  searchHint: "Type a question or a name.",
  searchLoading: "Searching…",
  searchCurrentContext: "Current context",
  searchSection: "Section",
  searchAllSections: "All sections",
  searchTags: "Tags",
  searchNoResults: "No sections match “{query}”.",
  searchFailed: "Search is unavailable. Close and try again.",
  accessAccount: "Account",
  accessSignIn: "Sign in",
  accessSignOut: "Sign out",
  accessSignInNotice: "Sign in to read this documentation.",
  accessDeniedNotice: "Your account does not have access to this documentation.",
  accessOptions: "Review access options",
  runExample: "Run example",
  activateComponent: "Open {name}",
  runExampleNamed: "Run {name} example",
  exampleLoading: "Loading example…",
  exampleRequires: "This example requires {context}.",
  exampleFailed: "Example could not load. Close and reopen to retry.",
  diagramSource: "Diagram source",
  copyCode: "Copy",
  copied: "Copied",
  copyFailed: "Copy failed",
  retryExample: "Retry preview",
  exampleNoScript: "Enable JavaScript to try this example.",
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
    productNavigation: "Produit {name}",
    documentationNavigation: "Documentation",
    editions: "Éditions",
    editionVersion: "Version",
    editionLocale: "Langue",
    editionUnavailable: "{value} (indisponible)",
    editionFallback: "{value} (en {target})",
    allEditions: "Toutes les éditions",
    onThisPage: "Sur cette page",
    backToTop: "Remonter en haut",
    toggleSidebar: "Afficher ou masquer la barre latérale",
    closeSidebar: "Fermer la barre latérale",
    documentationSections: "Sections de la documentation",
    breadcrumb: "Fil d’Ariane",
    readAsMarkdown: "Lire en Markdown ↗",
    openAsMarkdown: "Ouvrir en Markdown",
    announcement: "Annonce",
    enlargeImage: "Agrandir l’image",
    closeImage: "Fermer l’image",
    dismissBanner: "Fermer l’annonce",
    copyPage: "Copier la page",
    openInChatGpt: "Ouvrir dans ChatGPT",
    openInClaude: "Ouvrir dans Claude",
    manifest: "Manifeste ↗",
    forAgents: "Pour les agents",
    pageAsMarkdown: "Cette page en Markdown",
    editPage: "Modifier cette page ↗",
    pagination: "Pages",
    previousPage: "Précédent",
    nextPage: "Suivant",
    appearance: "Apparence",
    systemTheme: "Système",
    lightTheme: "Clair",
    darkTheme: "Sombre",
    search: "Rechercher",
    searchDocs: "Rechercher dans la documentation",
    quickstart: "Démarrage",
    closeSearch: "Fermer la recherche",
    clearSearch: "Effacer la recherche",
    searchTitle: "Recherche dans la documentation",
    searchQuery: "Requête de recherche",
    searchLanguage: "Langue de recherche",
    searchPlaceholder: "Rechercher dans cette édition…",
    searchHint: "Saisissez une question ou un nom.",
    viewAsMarkdown: "Voir en Markdown",
    agentIndex: "Index pour les agents",
    searchLoading: "Recherche en cours…",
    searchCurrentContext: "Contexte actuel",
    searchSection: "Section",
    searchAllSections: "Toutes les sections",
    searchTags: "Étiquettes",
    searchNoResults: "Aucune section ne correspond à « {query} ».",
    searchFailed: "La recherche est indisponible. Fermez puis réessayez.",
    accessAccount: "Compte",
    accessSignIn: "Se connecter",
    accessSignOut: "Se déconnecter",
    accessSignInNotice: "Connectez-vous pour lire cette documentation.",
    accessDeniedNotice: "Votre compte ne permet pas d’accéder à cette documentation.",
    accessOptions: "Voir les options d’accès",
    runExample: "Lancer l’exemple",
    activateComponent: "Ouvrir {name}",
    runExampleNamed: "Lancer l’exemple {name}",
    exampleLoading: "Chargement de l’exemple…",
    exampleRequires: "Cet exemple nécessite {context}.",
    exampleFailed: "L’exemple n’a pas pu être chargé. Fermez puis rouvrez pour réessayer.",
    diagramSource: "Source du diagramme",
    copyCode: "Copier",
    copied: "Copié",
    copyFailed: "Échec de la copie",
    retryExample: "Réessayer l’aperçu",
    exampleNoScript: "Activez JavaScript pour essayer cet exemple.",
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
export function labelsFor(
  locale: string,
  overrides: Record<string, Partial<Record<string, unknown>>> = {},
): Labels {
  for (const [key, values] of Object.entries(overrides))
    for (const [name, value] of Object.entries(values ?? {})) {
      if (!(name in englishLabels))
        throw new Error(
          `site.labels.${key}.${name} is not a label. Labels: ${Object.keys(englishLabels).join(", ")}.`,
        )
      if (typeof value !== "string" || !value.trim())
        throw new Error(`site.labels.${key}.${name} must be non-empty text.`)
    }
  const language = locale.split("-")[0]!
  return {
    ...englishLabels,
    ...builtIn[language],
    ...builtIn[locale],
    ...overrides[language],
    ...overrides[locale],
  } as Labels
}

export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)

export const editionTextFor = (labels: Labels): EditionText => ({
  ...englishEditionText,
  dimension: (name) =>
    name === "version"
      ? labels.editionVersion
      : name === "locale"
        ? labels.editionLocale
        : englishEditionText.dimension(name),
  unavailable: (value) => fill(labels.editionUnavailable, { value }),
  fallback: (value, original) => fill(labels.editionFallback, { value, target: original }),
  allEditions: labels.allEditions,
})

/** The labels the browser needs, embedded on each page so search and examples speak the page's language. */
export const clientLabelKeys = [
  "appearance",
  "systemTheme",
  "darkTheme",
  "lightTheme",
  "search",
  "searchDocs",
  "closeSearch",
  "clearSearch",
  "searchTitle",
  "searchQuery",
  "searchLanguage",
  "searchPlaceholder",
  "searchHint",
  "searchNoResults",
  "searchLoading",
  "searchCurrentContext",
  "searchSection",
  "searchAllSections",
  "searchTags",
  "searchFailed",
  "runExample",
  "activateComponent",
  "runExampleNamed",
  "exampleLoading",
  "exampleRequires",
  "exampleFailed",
  "retryExample",
  "diagramSource",
  "copyCode",
  "enlargeImage",
  "closeImage",
  "copyPage",
  "copied",
  "copyFailed",
  "props",
  "resetProps",
] as const
export type ClientLabels = Pick<Labels, (typeof clientLabelKeys)[number]>
export function readClientLabels(): ClientLabels {
  try {
    return { ...englishLabels, ...JSON.parse(document.body.dataset.docsLabels ?? "{}") }
  } catch {
    return englishLabels
  }
}
