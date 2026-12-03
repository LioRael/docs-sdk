import type { JSX } from "@solidjs/web"
import type {
  ContentRenderer as Renderer,
  ContentRendererProps as RendererProps,
  ContentRenderers as Renderers,
  RendererProfile as Profile,
} from "@docs-sdk-dev/web/renderers"

export { mergeRenderers, rendererFor } from "@docs-sdk-dev/web/renderers"
export type { ContentRenderContext } from "@docs-sdk-dev/web/renderers"
export type ContentRenderer = Renderer<JSX.Element>
export type ContentRendererProps = RendererProps<JSX.Element>
export type ContentRenderers = Renderers<JSX.Element>
export type RendererProfile = Profile<JSX.Element>

export const defineRenderers = (renderers: ContentRenderers) => renderers
export const defineThemeProfile = (profile: RendererProfile) => profile
