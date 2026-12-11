import { renderLandingHero, type LandingHero } from "@docs-sdk-dev/site/landing"
import "@docs-sdk-dev/site/landing.css"

const landing = {
  title: "Documentation",
  description: "Learn how to get started and find your way around.",
  actions: [{ label: "Read the docs", href: "./guide/introduction/", icon: "arrow" }],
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
  markdown: `${landing.description}\n\n[Read the docs](/guide/introduction/).`,
}

export default function Home() {
  return <div data-docs-islands-landing="" innerHTML={renderLandingHero(landing)} />
}
