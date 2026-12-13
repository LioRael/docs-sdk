import {
  DocsError,
  inlineCode,
  markdown,
  type ExampleControl,
  type ExampleControls,
} from "@docs-sdk-dev/core"
import { content, parseContentMarkdown, type Inline } from "@docs-sdk-dev/core/content"
import type { PropFact } from "./index.js"
/**
 * The text this preset writes inside sections, per locale. `{source}`, `{name}`, `{web}` and `{revision}` are filled in
 * as inline code. Section titles are not here: entries name them with section overrides, like any template.
 */
export const englishPresetText = {
  installation: "Copy {source} into a Solid 2 project with {web}.",
  preview: "The {name} example below demonstrates the component's default state and content.",
  source: "{source} exports {name} at revision {revision}.",
  prop: "Prop",
  type: "Type",
  required: "Required",
  default: "Default",
  description: "Description",
  yes: "Yes",
  no: "No",
  deprecated: "Deprecated.",
}
export type PresetText = typeof englishPresetText
const builtInText: Record<string, PresetText> = {
  en: englishPresetText,
  zh: {
    ...englishPresetText,
    installation: "将 {source} 复制到安装了 {web} 的 Solid 2 项目中。",
    preview: "下方的 {name} 示例展示组件的默认状态和内容。",
    source: "{source} 在修订版本 {revision} 中导出 {name}。",
    prop: "属性",
    type: "类型",
    required: "必填",
    default: "默认值",
    description: "说明",
    yes: "是",
    no: "否",
    deprecated: "已弃用。",
  },
  fr: {
    installation: "Copiez {source} dans un projet Solid 2 avec {web}.",
    preview: "L’exemple {name} ci-dessous montre l’état et le contenu par défaut du composant.",
    source: "{source} exporte {name} à la révision {revision}.",
    prop: "Propriété",
    type: "Type",
    required: "Requise",
    default: "Par défaut",
    description: "Description",
    yes: "Oui",
    no: "Non",
    deprecated: "Obsolète.",
  },
}
/** The text for a locale: project overrides, then built-in text for the locale or its language, then English. */
export function presetTextFor(
  locale: string | undefined,
  overrides: Record<string, Partial<PresetText>> = {},
): PresetText {
  for (const [key, values] of Object.entries(overrides))
    for (const name of Object.keys(values))
      if (!Object.hasOwn(englishPresetText, name))
        throw new DocsError(
          "DOCS_TEMPLATE_INVALID_CONFIG",
          `text.${key}.${name} is not text this preset writes.`,
          { field: `text.${key}.${name}` },
        )
  const language = locale?.split("-")[0]
  const base =
    (locale && builtInText[locale]) || (language && builtInText[language]) || englishPresetText
  return { ...base, ...(language ? overrides[language] : {}), ...(locale ? overrides[locale] : {}) }
}
const quote = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ")
export function codeFence(code: string, language: "tsx" | "vue" | "svelte" = "tsx") {
  const fence = "`".repeat(
    Math.max(2, ...[...code.matchAll(/`+/g)].map((match) => match[0].length)) + 1,
  )
  return `${fence}${language}\n${code.trim()}\n${fence}`
}
/** Props table projected from extracted facts. The facts, not this text, are the source of truth. */
export const propsTable = (props: readonly PropFact[], text: PresetText = englishPresetText) => {
  // The Default column appears only when some prop declares one, so tables without defaults stay as they were.
  const defaults = props.some((prop) => prop.default !== undefined)
  const head = [
    text.prop,
    text.type,
    text.required,
    ...(defaults ? [text.default] : []),
    text.description,
  ]
  const describe = (prop: PropFact) =>
    prop.deprecated === undefined
      ? prop.description
      : [`**${text.deprecated}**`, prop.deprecated, prop.description].filter(Boolean).join(" ")
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...props.map(
      (prop) =>
        `| ${[
          inlineCode(prop.name),
          inlineCode(quote(prop.type)),
          prop.required ? text.yes : text.no,
          ...(defaults ? [prop.default ? inlineCode(quote(prop.default)) : ""] : []),
          quote(describe(prop)),
        ].join(" | ")} |`,
    ),
  ].join("\n")
}

export function propsContent(data: {
  props: readonly PropFact[]
  text: PresetText
  source: string
}) {
  const { props, text } = data
  const defaults = props.some((prop) => prop.default !== undefined)
  const columns = [
    text.prop,
    text.type,
    text.required,
    ...(defaults ? [text.default] : []),
    text.description,
  ]
  const rows: (Inline | Inline[] | string)[][] = []
  for (const prop of props) {
    // Descriptions may contain authored Markdown. Preserve opaque constructs through the existing Markdown path.
    const description = [prop.deprecated, prop.description]
      .filter(Boolean)
      .join(" ")
      .replaceAll("\n", " ")
    const blocks = /[^\p{L}\p{N} .,;:!?()\-]/u.test(description)
      ? parseContentMarkdown(description).content.blocks
      : [content.paragraph(description)]
    if (blocks.length > 1 || (blocks[0] && blocks[0].type !== "paragraph"))
      return markdown(propsTable(props, text), data.source)
    const details: Inline[] = blocks[0]?.type === "paragraph" ? blocks[0].children : []
    const cell: Inline[] =
      prop.deprecated === undefined
        ? details
        : [
            { type: "strong", children: [content.text(text.deprecated)] },
            ...(details.length ? [content.text(" "), ...details] : []),
          ]
    rows.push([
      content.inlineCode(prop.name),
      content.inlineCode(prop.type),
      prop.required ? text.yes : text.no,
      ...(defaults ? [prop.default ? content.inlineCode(prop.default) : ""] : []),
      cell,
    ])
  }
  return { ...content.group([content.table({ columns, rows })]), source: data.source }
}

/**
 * The props a reader can change in the preview: those whose type a control can edit, each starting from the example's
 * value, then the documented default. Only an example that is one element of the component with literal props gets a
 * playground, so the playground opens exactly as the example does.
 */
export function componentControls(
  props: readonly PropFact[],
  example: Record<string, string | number | boolean> | undefined,
  input: { source: string; export: string; trace?: boolean },
): ExampleControls | undefined {
  if (!example || props.some((prop) => prop.required && !Object.hasOwn(example, prop.name)))
    return undefined
  const literal = (value: string | undefined) => {
    if (value === undefined) return undefined
    if (value === "true" || value === "false") return value === "true"
    if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value)
    const quoted = /^(["'`])(.*)\1$/.exec(value)
    return quoted ? quoted[2] : undefined
  }
  const controls = props.flatMap((prop): ExampleControl[] => {
    const type = prop.type.replace(/\s*\|\s*undefined$/, "").trim()
    const value = example[prop.name] ?? literal(prop.default)
    const base = { name: prop.name, ...(prop.description ? { description: prop.description } : {}) }
    if (type === "boolean")
      return [{ ...base, kind: "boolean", ...(typeof value === "boolean" && { value }) }]
    if (type === "number")
      return typeof value === "number" || value === undefined
        ? [{ ...base, kind: "number", ...(value !== undefined ? { value } : {}) }]
        : []
    if (type === "string")
      return [{ ...base, kind: "string", ...(typeof value === "string" && { value }) }]
    const options =
      prop.variants ?? type.split("|").map((item) => /^\s*"([^"]*)"\s*$/.exec(item)?.[1])
    if (options.length > 1 && options.every((option) => option !== undefined))
      return [
        {
          ...base,
          kind: "select",
          options: options as string[],
          ...(typeof value === "string" && options.includes(value) ? { value } : {}),
        },
      ]
    // Children that the example gives as text can be edited as text.
    if (prop.name === "children" && typeof value === "string")
      return [{ ...base, kind: "text", value }]
    return []
  })
  const fixed = Object.fromEntries(
    Object.entries(example).filter(([name]) => !controls.some((control) => control.name === name)),
  )
  return controls.length
    ? {
        source: input.source,
        export: input.export,
        props: controls,
        ...(input.trace && { trace: true }),
        ...(Object.keys(fixed).length ? { fixed } : {}),
      }
    : undefined
}
