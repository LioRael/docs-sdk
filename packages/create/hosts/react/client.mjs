import { createElement } from "react"
import { hydrateRoot } from "react-dom/client"
import "@docs-sdk-dev/react/styles.css"
import { Page } from "./page.mjs"

const { page, nativeChunk } = JSON.parse(document.getElementById("docs-page-data").textContent)
if (nativeChunk) page.native = await import(nativeChunk)
hydrateRoot(document.getElementById("docs-root"), createElement(Page, { page }))
