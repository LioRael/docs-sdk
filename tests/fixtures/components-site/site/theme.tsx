import { defineTheme } from "@docs-sdk-dev/solid/theme"

// Content-only overrides keep the Site shell and its route lifecycle.
export default defineTheme({ renderers: {
  paragraph: props => props.renderDefault(),
  "component:Counter": props => props.renderIslandFallback?.(portable => <aside data-server-preview="counter">{portable}</aside>),
  "component:Toggle": props => props.renderIslandFallback?.(portable => <aside data-server-preview="toggle">{portable}</aside>),
} })
