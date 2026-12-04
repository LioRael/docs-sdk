import { createElement } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"
import "@docs-sdk-dev/react/styles.css"
import { ContextSurface } from "@docs-sdk-dev/react/internal/context"
import { PackageIslands } from "./.docs-sdk/package-islands.mjs"
import { Page } from "./page.mjs"

const { page, nativeChunk, packageIslands, packageOnly } = JSON.parse(
  document.getElementById("docs-page-data").textContent,
)
if (packageOnly) {
  const marker = document.querySelector("[data-docs-package-root]")
  const islands = createElement(PackageIslands)
  createRoot(marker).render(
    packageOnly.contract ? createElement(ContextSurface, packageOnly, islands) : islands,
  )
} else {
  if (nativeChunk) page.native = await import(nativeChunk)
  hydrateRoot(
    document.getElementById("docs-root"),
    createElement(Page, {
      page,
      islands: packageIslands ? createElement(PackageIslands) : undefined,
    }),
  )
}
