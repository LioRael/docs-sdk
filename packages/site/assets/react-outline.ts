import { createElement as element, Fragment } from "react"

function icon(d: string) {
  return element(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      "aria-hidden": true,
    },
    element("path", { d, strokeLinecap: "round", strokeLinejoin: "round" }),
  )
}

export function outlineLinks(
  labels: { openAsMarkdown: string; editPage: string; backToTop: string },
  markdown: string | undefined,
  edit: string | undefined,
  top: boolean,
  mode = "auto",
) {
  if (!markdown && !edit && !top) return null
  const arrow = icon("M7 17 17 7M7 7h10v10")
  return element(
    Fragment,
    null,
    markdown &&
      element(
        "a",
        { href: markdown, target: "_blank", rel: "noreferrer", "data-docs-open-markdown": "" },
        labels.openAsMarkdown,
        arrow,
      ),
    edit && element("a", { className: "edit", href: edit }, labels.editPage, arrow),
    top &&
      element(
        "a",
        {
          className: "back-to-top",
          href: "#",
          "data-docs-scroll-top-action": "",
          "data-docs-scroll-to-top": mode,
          inert: mode !== "on",
        },
        icon("M12 19V6m-5 5 5-5 5 5"),
        labels.backToTop,
      ),
  )
}

export function footerLinks(
  labels: { forAgents: string; editPage: string; pageAsMarkdown: string },
  agentIndexHref: string,
  manifestHref: string,
  markdownHref: string | undefined,
  edit: string | undefined,
) {
  const links = (mobile: boolean) =>
    element(
      "nav",
      {
        "aria-label": labels.forAgents,
        "data-docs-nav": mobile ? "mobile-footer" : "footer",
        className: mobile ? undefined : "footer-agent-links",
      },
      element("a", { href: agentIndexHref }, "llms.txt"),
      element("a", { href: manifestHref }, "manifest.json"),
      markdownHref &&
        element(
          "a",
          { href: markdownHref, "data-docs-footer-page-link": "" },
          labels.pageAsMarkdown,
        ),
      edit &&
        element(
          "a",
          {
            href: edit,
            ...(mobile ? { "data-docs-footer-page-link": "" } : { className: "footer-edit" }),
          },
          labels.editPage,
        ),
    )
  return element(
    Fragment,
    null,
    links(false),
    element(
      "details",
      { className: "footer-agent-menu" },
      element("summary", null, labels.forAgents),
      links(true),
    ),
  )
}
