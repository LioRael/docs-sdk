const github = "https://github.com/LioRael/docs-sdk"
const copy = {
  en: {
    read: "Read the docs",
    playground: "Playground",
    summary: "One Markdown source for your docs site, in-app guides, and coding agents.",
    pauseLabel: "Pause animation",
    playLabel: "Play animation",
  },
  "zh-CN": {
    read: "阅读文档",
    playground: "在线演练",
    summary: "一份 Markdown，同时用于文档站、应用内指南和编程 Agent。",
    pauseLabel: "暂停动画",
    playLabel: "播放动画",
  },
}

export type Language = keyof typeof copy

export function home(language: Language) {
  const text = copy[language]
  const prefix = language === "en" ? "" : "/zh-CN"
  return {
    title: "Docs SDK",
    layout: "mark",
    description: text.summary,
    silk: { playLabel: text.playLabel, pauseLabel: text.pauseLabel },
    logo: { src: "/landing/mark.svg" },
    actions: [
      { label: text.read, href: prefix + "/get-started/quick-start/", icon: "arrow" },
      { label: text.playground, href: prefix + "/playground/" },
      { label: "GitHub", href: github, icon: "github" },
    ],
  } as const
}

export function landingProjection(language: Language) {
  const { description, actions } = home(language)
  return {
    markdown: [description, ...actions.map(({ label, href }) => `[${label}](${href})`)].join(
      "\n\n",
    ),
  }
}
