import { defineTheme } from "@docs-sdk-dev/solid/theme"
import "./component-reference.css"

// The sidebar and outline arrive after the header in streamed component guides.
export default defineTheme({ blockPaintUntilDocumentReady: true })
