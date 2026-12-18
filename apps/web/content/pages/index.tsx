import { Landing } from "./_parts/landing"
import { landingProjection } from "./_parts/landing-content"

export const meta = {
  title: "Docs SDK",
  description:
    "Write docs once. Reuse content with templates and adapt it to the reader’s framework or product.",
  dimensions: { locale: "en" },
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = landingProjection("en")

export default function Index() {
  return <Landing language="en" />
}
