export const key = "docs-sdk:official-reader-appearance:v1"
export const selectorStyle = "data-docs-selector-style"
export const defaultSelectorStyle = "separate"
export const settingsIconPath = "M3 5h5m3 0h6M3 10h9m3 0h2M3 15h3m3 0h8M8 3v4m4 1v4m-6 1v4"

// A parser-inserted stylesheet in the head blocks the first paint of the saved layout.
export const prepareSelectorStyle =
  `try{if(JSON.parse(localStorage.getItem("${key}"))?.group===true){` +
  `const link=document.querySelector("[data-docs-chrome-style]");` +
  `if(link)document.write(link.outerHTML.replace("<link","<link rel=stylesheet"));` +
  `document.documentElement.setAttribute("${selectorStyle}","group")}}catch{}`
