import { createElement, Fragment } from "react"
export function Button() {
  return createElement(Fragment, null,
    createElement("link", {rel:"stylesheet", href:"/notion-demo/button-tailwind.css"}),
    createElement("button", { className: "rounded-[37px]" }, "React utility button"))

}
