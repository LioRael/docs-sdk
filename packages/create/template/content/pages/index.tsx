import { renderLandingHero, type LandingHero } from "@docs-sdk-dev/site/landing"
import "@docs-sdk-dev/site/landing.css"

const landing = {
  layout: "{{landing}}",
  title: "Documentation",
  headline: ["From draft", "to first", "edition."],
  description: "Create your first page in Markdown and publish it as a documentation site.",
  actions: [
    {
      label: "Introduction",
      href: "./guide/introduction/",
      icon: "book",
      description: "Set up your workspace.",
    },
    {
      label: "Project structure",
      href: "./guide/introduction/#project-structure",
      icon: "cube",
      description: "Find your pages and assets.",
    },
    {
      label: "Writing pages",
      href: "./guide/writing/",
      icon: "pen",
      description: "Publish a Markdown page.",
    },
  ],
} satisfies LandingHero

export const meta = {
  title: landing.title,
  description: landing.description,
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}
export const layout = false
export const projection = {
  markdown: [
    landing.description,
    ...landing.actions.map(({ label, href }) => `[${label}](${href.replace(/^\.\//, "/")})`),
  ].join("\n\n"),
}

export default function Home() {
  return <div data-docs-islands-landing="" innerHTML={renderLandingHero(landing)} />
}
