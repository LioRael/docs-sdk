import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"
import { staticRegion } from "@docs-sdk-dev/solid/theme"
import { key } from "./preferences.js"

// Only replay saved layout overrides. Keep the site's original attributes for Reset.
// The optional stylesheet must enter the parser before it can paint a different layout.
const prepareLayout =
  `try{const v=JSON.parse(localStorage.getItem("${key}"));if(v){const r=document.documentElement,d=r.dataset;` +
  "document.currentScript.defaults=r.cloneNode(false);" +
  'const l=document.querySelector("[data-docs-chrome-style]");' +
  'if(l)document.write(l.outerHTML.replace("<link","<link rel=stylesheet"));' +
  'if(v.pageHeader)d.docsHeader="top";if(v.group)d.docsSelectorStyle="group";' +
  'if(v.footer!=null)d.docsFooter=d.docsMobileFooter=v.footer?"fixed":"hidden";' +
  'if(v.footer){d.docsFooterAgentResources="on";d.docsAppearancePlacement="outline"}' +
  'if(v.sections==="vertical")d.docsSections=v.sections}}catch{}'

export default defineThemePlugin({
  theme: {
    slots: {
      "document.head": staticRegion(() => (
        <script data-docs-plugin="reader-appearance" innerHTML={prepareLayout} />
      )),
    },
  },
})
