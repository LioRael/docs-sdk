import { createComponent, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  presentationLinkHost,
  type PresentationLink,
  type PresentationValue,
  type ResolvedPresentationItem,
} from "@docs-sdk-dev/web/document"
import type { PresentationItemProps, ThemePresentation } from "@docs-sdk-dev/web/theme"

const githubPath =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"

/** Icons every theme can name without registering a NavigationIcon. */
function builtInIcon(name: string): JSX.Element | undefined {
  if (name === "github")
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14">
        <path fill="currentColor" fill-rule="evenodd" d={githubPath} />
      </svg>
    )
}

function ExternalMark() {
  return (
    <svg
      aria-hidden="true"
      data-docs-presentation-external=""
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>
  )
}

export interface PresentationRenderOptions {
  document: PresentationItemProps<JSX.Element>["document"]
  locale: string
  labels?: PresentationItemProps<JSX.Element>["labels"]
  renderers?: ThemePresentation<JSX.Element>["renderers"]
  /** Resolve a named icon, such as a theme's NavigationIcon. Built-in names are used when it returns nothing. */
  icon?(name: string): JSX.Element | undefined
  /** Render a document section that an item stands for. */
  section?(id: string): JSX.Element
}

function PresentationAnchor(props: {
  link: PresentationLink
  options: PresentationRenderOptions
  host?: boolean
}) {
  const icon = () => {
    const name = props.link.icon
    return name ? (props.options.icon?.(name) ?? builtInIcon(name)) : undefined
  }
  return (
    <a
      href={props.link.href}
      target={props.link.external ? "_blank" : undefined}
      rel={props.link.external ? "noreferrer" : undefined}
      title={props.link.description}
      data-docs-presentation-link=""
    >
      {icon() && <span data-docs-presentation-icon="">{icon()}</span>}
      <span>{props.link.label}</span>
      {props.host && presentationLinkHost(props.link) && (
        <span data-docs-presentation-host="">{presentationLinkHost(props.link)}</span>
      )}
      {props.link.external && <ExternalMark />}
    </a>
  )
}

function presentationValue(
  value: PresentationValue,
  options: PresentationRenderOptions,
): JSX.Element {
  if (value.kind === "text") return value.text
  if (value.kind === "link") return <PresentationAnchor link={value.link} options={options} />
  return (
    <span data-docs-presentation-values="">
      {value.values.map((item) => (
        <span>{presentationValue(item, options)}</span>
      ))}
    </span>
  )
}

/** The built-in rendering of one item: links, properties, tags, text or the section it stands for. */
export function presentationContent(
  item: ResolvedPresentationItem,
  options: PresentationRenderOptions,
): JSX.Element {
  const content = item.content
  switch (content.kind) {
    case "links":
      return (
        <ul data-docs-presentation-links={item.variant}>
          {content.links.map((link) => (
            <li>
              <PresentationAnchor link={link} options={options} host={item.variant === "list"} />
            </li>
          ))}
        </ul>
      )
    case "properties":
      return (
        <dl
          data-docs-presentation-properties=""
          data-slot={item.id === "metadata" ? "docs-metadata" : undefined}
        >
          {content.properties.map((property) => (
            <div>
              <dt>{property.label}</dt>
              <dd>{presentationValue(property.value, options)}</dd>
            </div>
          ))}
        </dl>
      )
    case "tags":
      return (
        <ul data-docs-presentation-tags="">
          {content.tags.map((tag) => (
            <li>{tag}</li>
          ))}
        </ul>
      )
    case "text":
      return <p data-docs-presentation-text="">{content.text}</p>
    case "section":
      return options.section?.(content.section) ?? null
    case "data":
      return null
  }
}

export function PresentationItem(props: {
  item: ResolvedPresentationItem
  options: PresentationRenderOptions
}) {
  const body = () => {
    const { item, options } = props
    const renderer = options.renderers?.[item.variant] ?? options.renderers?.[item.id]
    const builtIn = presentationContent(item, options)
    return renderer
      ? createComponent(renderer, {
          item,
          document: options.document,
          locale: options.locale,
          labels: options.labels,
          children: builtIn,
        })
      : builtIn
  }
  return (
    <div
      class="docs-presentation-item"
      data-docs-presentation-item={props.item.id}
      data-docs-presentation-variant={props.item.variant}
    >
      {props.item.label && <p data-docs-presentation-label="">{props.item.label}</p>}
      {body()}
    </div>
  )
}

/** Render the items of one region in order, or nothing when the region has none. */
export function PresentationRegion(props: {
  region: string
  items: readonly ResolvedPresentationItem[]
  options: PresentationRenderOptions
}) {
  return (
    <Show when={props.items.length > 0}>
      <div class="docs-presentation" data-docs-presentation={props.region}>
        {props.items.map((item) => (
          <PresentationItem item={item} options={props.options} />
        ))}
      </div>
    </Show>
  )
}
