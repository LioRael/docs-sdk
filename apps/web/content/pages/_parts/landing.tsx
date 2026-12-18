import { renderLandingHero } from "@docs-sdk-dev/site/landing"
import { home, type Language } from "./landing-content"
import "@docs-sdk-dev/site/landing.css"
import "./landing.css"
import "../../../site/landing-transition.css"

export function Landing(props: { language: Language }) {
  return (
    <div
      class="landing"
      data-docs-islands-landing=""
      innerHTML={renderLandingHero(home(props.language))}
    />
  )
}
