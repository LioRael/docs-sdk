import "./landing.css"
import "../../../site/landing-transition.css"

const github = "https://github.com/LioRael/docs-sdk"
const copy = {
  en: {
    tagline: ["Write in Markdown.", "Publish anywhere."],
    read: "Read the docs",
    publishing: "Publishing options",
    formats: ["A site, an app,", "or a portable package."],
    formatDescription: "Start with the format you need today. Your Markdown remains yours.",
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
      "Choose a task and starting point to give your coding agent. Build a site, integrate an application, or read and publish documentation from code.",
    markdownSection: "## What are you building?",
    markdownExample: "Build HTML and Markdown for a static host.",
    desktopPreview: "Quick Start in the desktop documentation layout",
    mobilePreview: "Quick Start in the mobile documentation layout",
    resources: "Project resources",
    about: "About Docs SDK",
    api: "Documentation API",
  },
  "zh-CN": {
    tagline: ["用 Markdown 写作。", "随处发布。"],
    read: "阅读文档",
    publishing: "发布方式",
    formats: ["独立站点、应用，", "或可移植的文档包。"],
    formatDescription: "从你今天需要的形式开始。Markdown 始终由你掌握。",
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
    markdownTitle: "# 快速入门",
    markdownLead: "为编码 Agent 选择任务和起点。构建站点、接入应用，或在代码中读取和发布文档。",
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

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        fill-rule="evenodd"
        d="M8 .13c-4.42 0-8 3.6-8 8.07 0 3.57 2.3 6.58 5.47 7.65.4.08.55-.17.55-.39L6 13.96c-2.23.49-2.7-.95-2.7-.95-.35-.94-.88-1.18-.88-1.18-.73-.5.05-.5.05-.5.8.06 1.23.84 1.23.84.72 1.22 1.87.88 2.33.66.07-.52.28-.88.5-1.08-1.77-.19-3.64-.88-3.64-3.98 0-.88.32-1.6.82-2.16-.07-.2-.35-1.03.08-2.14 0 0 .68-.21 2.2.83a7.7 7.7 0 0 1 4 0c1.53-1.04 2.2-.83 2.2-.83.45 1.11.17 1.94.09 2.14.52.56.82 1.28.82 2.16 0 3.1-1.87 3.78-3.66 3.98.3.26.54.74.54 1.5v2.21c0 .22.14.47.54.4A8.1 8.1 0 0 0 16 8.2 8 8 0 0 0 8 .13"
      />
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
    <div class="landing">
      <section class="landing-hero" aria-labelledby="landing-title">
        <div class="landing-intro landing-island">
          <img class="landing-mark" src="/favicon.svg" width="58" height="58" alt="" />
          <h1 id="landing-title">Docs SDK</h1>
          <p class="landing-tagline">
            {text.tagline[0]}
            <br />
            {text.tagline[1]}
          </p>
          <div class="landing-actions">
            <a class="landing-primary" href={guide}>
              {text.read}
              <Arrow />
            </a>
            <a class="landing-github" href={github}>
              <GitHubMark />
              GitHub
            </a>
          </div>
        </div>

        <div class="landing-stage landing-stage-desktop landing-island">
          <div
            class="landing-preview landing-desktop-frame"
            role="img"
            aria-label={text.desktopPreview}
          />
        </div>

        <div class="landing-stage landing-stage-mobile landing-island">
          <div class="landing-phone">
            <div
              class="landing-preview landing-phone-screen"
              role="img"
              aria-label={text.mobilePreview}
            />
          </div>
        </div>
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
          />
        </div>
      </footer>
    </div>
  )
}
