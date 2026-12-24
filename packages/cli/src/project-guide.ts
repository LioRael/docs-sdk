import type { ProjectGuide } from "@docs-sdk-dev/core/adaptive"

declare const __DOCS_REQUIREMENTS__: Record<
  "releases" | "solid" | "react" | "next" | "astro",
  Record<string, string>
>

declare const __DOCS_STARTER__: {
  private: true
  type: "module"
  engines: { node: string }
  scripts: Record<"dev" | "build" | "check" | "validate", string>
  dependencies: Record<string, string>
  devDependencies: { vite: string }
}

/** The matching static Site dependencies and commands for a downloadable documentation project. */
export function docsStarterManifest(name: string) {
  return { name, ...__DOCS_STARTER__ }
}

/** Browser-safe reading paths for this CLI release, using peer versions from the host packages. */
export function docsSdkGuides(locale: "en" | "zh-CN" = "en"): ProjectGuide[] {
  const { releases, solid, react, next, astro } = __DOCS_REQUIREMENTS__
  const zh = locale === "zh-CN"
  const base = zh ? "/zh-CN" : ""
  const adapter = (host: string) => {
    const name = "@docs-sdk-dev/" + host
    return { [name]: releases[name]! }
  }
  const reactPeers = { react: react.react!, "react-dom": react["react-dom"]! }
  const reactInstall = { ...adapter("react"), "@ui-sdk/core": react["@ui-sdk/core"]! }
  const nextApp = { framework: "react", integration: "next" }
  const reader = base + "/sdk/reader/"
  return [
    {
      id: "next",
      title: zh ? "接入 Next.js App Router" : "Connect the Next.js App Router",
      description: zh
        ? "在服务端模块中打开发布物，让现有路由调用 docs.getPage。"
        : "Open the publication in a server module and call docs.getPage from your existing route.",
      href: base + "/framework/hosts/next-existing/",
      when: { ...nextApp, router: "app" },
      requires: { ...reactPeers, ...next },
      compatible: releases,
      install: { ...adapter("next"), ...reactInstall },
    },
    {
      id: "pages",
      title: zh ? "在 Pages Router 中使用 Reader" : "Use Reader with the Pages Router",
      description: zh
        ? "Next.js 适配器需要 App Router。保留 Pages Router 时，可以在服务端读取已发布的文档。"
        : "The Next.js adapter requires the App Router. Keep the Pages Router and read the publication on the server.",
      href: reader,
      when: { ...nextApp, router: "pages" },
      compatible: releases,
      install: adapter("reader"),
    },
    {
      id: "router",
      title: zh ? "选择 Next.js 路由" : "Choose a Next.js router",
      description: zh
        ? "仅凭 package.json 无法判断路由。选择 app 或 pages，也可以在项目中运行 docs connect --adapt。"
        : "The manifest cannot identify your router. Select app or pages, or run docs connect --adapt in the project.",
      href: base + "/sdk/project-context/",
      when: { ...nextApp, router: null },
      requires: next,
      compatible: releases,
    },
    {
      id: "react",
      title: zh ? "在 React 中渲染文档" : "Render a guide in React",
      description: zh
        ? "在构建时运行 docs prepare-web，再从服务端入口渲染 DocsPage。"
        : "Run docs prepare-web at build time, then render DocsPage from the server entry.",
      href: base + "/framework/rendering/#render-a-guide-on-the-server",
      when: ["all", { framework: "react" }, ["not", { integration: "next" }]],
      requires: reactPeers,
      compatible: releases,
      install: reactInstall,
    },
    {
      id: "solid",
      title: zh ? "在 Solid 中渲染文档" : "Render a guide in Solid",
      description: zh
        ? "将请求路径映射到文档标识，再在自己的布局中渲染文档。"
        : "Map the requested route to a document identity and render the guide in your own layout.",
      href: base + "/framework/rendering/#render-a-guide-on-the-server",
      when: { framework: "solid" },
      requires: { "solid-js": solid["solid-js"]! },
      compatible: releases,
      install: {
        ...adapter("solid"),
        "@solidjs/web": solid["@solidjs/web"]!,
        "@ui-sdk/core": solid["@ui-sdk/core"]!,
      },
    },
    {
      id: "astro",
      title: zh ? "为 Astro 添加文档" : "Add docs to Astro",
      description: zh
        ? "将 docsAstro 接入现有配置，保留 Astro 路由和布局。"
        : "Add docsAstro to your existing configuration and keep your Astro routes and layout.",
      href: base + "/framework/hosts/astro/",
      when: { framework: "astro" },
      requires: astro,
      compatible: releases,
      install: adapter("astro"),
    },
    {
      id: "reader",
      title: zh ? "用 Reader 读取发布物" : "Read a publication with Reader",
      description: zh
        ? "使用与框架无关的 Reader，在应用中自行渲染文档。"
        : "Use the framework-independent Reader and render the returned content in your app.",
      href: reader,
      when: { framework: ["svelte", "vue"] },
      compatible: releases,
      install: adapter("reader"),
    },
  ]
}
