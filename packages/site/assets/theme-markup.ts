import { isDefaultDocsLayout } from "@docs-sdk-dev/web/theme"

/** Only visual tokens can be applied without changing the markup the client may need to activate. */
export function themeChangesMarkup(theme: object) {
  return Object.entries(theme).some(
    ([key, value]) =>
      key !== "tokens" &&
      key !== "blockPaintUntilDocumentReady" &&
      value != null &&
      !isDefaultDocsLayout(value),
  )
}
