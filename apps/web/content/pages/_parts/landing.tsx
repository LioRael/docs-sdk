import { renderLandingHero } from "@docs-sdk-dev/site/landing"
import "@docs-sdk-dev/site/landing.css"
import { ReaderSettingsLauncher } from "../../../site/reader-appearance/launcher.js"
import "./landing.css"
import "../../../site/landing-transition.css"

const github = "https://github.com/LioRael/docs-sdk"
const copy = {
  en: {
    tagline: ["Write once.", "Adapt to context."],
    read: "Read the docs",
    playground: "Playground",
    try: "Try it here",
    open: "Open playground",
    demo: "Switch between Solid and React, edit a template for two guides, or inspect the Markdown an agent reads.",
    publishing: "Publishing options",
    formats: ["A site, an app,", "or a portable package."],
    formatDescription: "An open-source documentation framework. Your Markdown remains yours.",
    options: [
      ["Docs Site", "Build a standalone documentation site.", "/site/development/"],
      ["Docs Framework", "Embed documentation in an existing application.", "/framework/overview/"],
      ["Docs SDK", "Publish and consume portable documentation.", "/sdk/overview/"],
    ],
    source: "Source Markdown",
    sourceTitle: ["Your docs are still", "Markdown."],
    sourceDescription:
      "Readers can open the published Markdown from the page. The same guide is available to browsers, scripts, and coding agents.",
    openMarkdown: "Open the Quick Start Markdown",
    markdownTitle: "# Quick Start",
    markdownLead:
      "Choose a task and a starting point. Share the resulting URL or open the matching Markdown to give the instructions to your coding agent.",
    markdownSection: "## What are you building?",
    markdownExample: "Build HTML and Markdown for a static host.",
    desktopPreview: "Quick Start in the desktop documentation layout",
    mobilePreview: "Quick Start in the mobile documentation layout",
    resources: "Project resources",
    about: "About Docs SDK",
    api: "Documentation API",
  },
  "zh-CN": {
    tagline: ["一次编写。", "随场景而变。"],
    read: "阅读文档",
    playground: "在线演练",
    try: "在这里试用",
    open: "打开在线演练",
    demo: "在 Solid 和 React 之间切换，用同一份模板修改两篇指南，或查看 Agent 读到的 Markdown。",
    publishing: "发布方式",
    formats: ["独立站点、应用，", "或可移植的文档包。"],
    formatDescription: "开源文档框架。Markdown 始终由你掌握。",
    options: [
      ["Docs Site", "构建独立的文档站点。", "/site/development/"],
      ["Docs Framework", "把文档嵌入现有应用。", "/framework/overview/"],
      ["Docs SDK", "发布和读取可移植的文档。", "/sdk/overview/"],
    ],
    source: "源 Markdown",
    sourceTitle: ["你的文档依然是", "Markdown。"],
    sourceDescription:
      "读者可以直接从页面打开发布的 Markdown。同一份指南可供浏览器、脚本和编码 Agent 阅读。",
    openMarkdown: "打开快速入门的 Markdown",
    markdownTitle: "# 快速开始",
    markdownLead:
      "选择任务和项目类型后，可以分享当前网址，或打开对应的 Markdown，把任务交给编码 Agent。",
    markdownSection: "## 你想构建什么？",
    markdownExample: "生成可部署到静态托管平台的 HTML 和 Markdown。",
    desktopPreview: "英文快速入门的桌面文档布局",
    mobilePreview: "英文快速入门的移动文档布局",
    resources: "项目资源",
    about: "关于 Docs SDK",
    api: "文档 API",
  },
}

function Arrow(props: { diagonal?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={props.diagonal ? "M7 17 17 7M7 7h10v10" : "M4 12h15m-6-6 6 6-6 6"} />
    </svg>
  )
}

function FileGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9Zm0 0v6h6M8 13h8m-8 4h6" />
    </svg>
  )
}

export function Landing(props: { language: keyof typeof copy }) {
  const text = copy[props.language]
  const prefix = props.language === "en" ? "" : "/zh-CN"
  const guide = prefix + "/get-started/quick-start/"
  const markdown = "/content" + guide + "index.md"

  return (
    <div class="landing" data-docs-islands-landing="">
      <div
        class="landing-hero-slot"
        innerHTML={renderLandingHero({
          title: "Docs SDK",
          entrance: false,
          description: text.tagline,
          logo: { src: "/favicon.svg" },
          actions: [
            { label: text.read, href: guide, icon: "arrow" },
            { label: "GitHub", href: github, icon: "github" },
          ],
          previews: {
            desktop: {
              src: "/landing/quick-start-desktop.webp",
              darkSrc: "/landing/quick-start-desktop-dark.webp",
              alt: text.desktopPreview,
            },
            mobile: {
              src: "/landing/quick-start-mobile.webp",
              darkSrc: "/landing/quick-start-mobile-dark.webp",
              alt: text.mobilePreview,
            },
          },
        })}
      />

      <section class="landing-demo landing-island" aria-labelledby="landing-demo-title">
        <div class="landing-demo-heading">
          <h2 id="landing-demo-title">{text.playground}</h2>
          <p>{text.demo}</p>
          <a class="landing-markdown-link" href={prefix + "/playground/"}>
            {text.open} <Arrow diagonal />
          </a>
        </div>
        <details>
          <summary>{text.try}</summary>
          <iframe title={text.playground} loading="lazy" src={prefix + "/playground/"} />
        </details>
      </section>

      <section
        class="landing-section landing-publishing landing-island"
        aria-labelledby="landing-publishing-title"
      >
        <div class="landing-section-copy">
          <p class="landing-label">{text.publishing}</p>
          <h2 id="landing-publishing-title">
            {text.formats[0]}
            <br />
            {text.formats[1]}
          </h2>
          <p>{text.formatDescription}</p>
        </div>
        <ul class="landing-products" role="list">
          {text.options.map(([name, description, href], index) => (
            <li>
              <a href={prefix + href}>
                <span class="landing-number" aria-hidden="true">
                  0{index + 1}
                </span>
                <span>
                  <strong>{name}</strong>
                  <span>{description}</span>
                </span>
                <Arrow diagonal />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section
        class="landing-section landing-source landing-island"
        aria-labelledby="landing-source-title"
      >
        <div class="landing-section-copy">
          <p class="landing-label">{text.source}</p>
          <h2 id="landing-source-title">
            {text.sourceTitle[0]}
            <br />
            {text.sourceTitle[1]}
          </h2>
          <p>{text.sourceDescription}</p>
          <a class="landing-markdown-link" href={markdown}>
            {text.openMarkdown}
            <Arrow diagonal />
          </a>
        </div>
        <figure class="landing-code">
          <figcaption>
            <FileGlyph />
            {markdown.slice(1)}
          </figcaption>
          <pre>
            <code>
              <strong>{text.markdownTitle}</strong>
              {"\n\n"}
              {text.markdownLead}
              {"\n\n"}
              <b>{text.markdownSection}</b>
              {"\n\n"}
              {text.markdownExample}
            </code>
          </pre>
        </figure>
      </section>

      <footer class="landing-footer landing-island">
        <nav aria-label={text.resources}>
          <a href="/llms.txt">llms.txt</a>
          <a href="/manifest.json">manifest.json</a>
          <a href={prefix + "/reference/cli/"}>Docs SDK CLI</a>
          <a href={prefix + "/mcp/"}>Docs SDK MCP</a>
          <a href="https://github.com/LioRael">
            {props.language === "en" ? "Maintainer" : "维护者"}
          </a>
        </nav>
        <div class="landing-footer-tools">
          <a href={prefix + "/about/"}>
            {text.about}
            <Arrow diagonal />
          </a>
          <a href={prefix + "/developers/"}>
            {text.api}
            <Arrow diagonal />
          </a>
          <div
            class="appearance footer-appearance"
            data-docs-appearance=""
            data-docs-appearance-select=""
            data-docs-appearance-preset="default"
            data-docs-appearance-eager=""
            hidden
          >
            <div data-docs-appearance-control />
            <ReaderSettingsLauncher locale={props.language} />
          </div>
        </div>
      </footer>
    </div>
  )
}
