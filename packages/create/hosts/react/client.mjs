import { createElement } from "react"
import { hydrateRoot } from "react-dom/client"
import "@docs-sdk-dev/react/styles.css"
import { Page } from "./page.mjs"

const page = JSON.parse(document.getElementById("docs-page-data").textContent)
hydrateRoot(document.getElementById("docs-root"), createElement(Page, { page }))
