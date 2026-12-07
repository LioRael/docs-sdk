const lineSelection = /^[1-9]\d*(?:-[1-9]\d*)?(?:,[1-9]\d*(?:-[1-9]\d*)?)*$/
const selections = ["highlight", "focus", "added", "removed"] as const

export function codeLineMeta(props: Readonly<Record<string, string>>) {
  return [
    ...selections.flatMap((name) => (props[name] === undefined ? [] : [`${name}=${props[name]}`])),
    ...(props.lineNumbers === undefined ? [] : [`lineNumbers=${props.lineNumbers}`]),
  ].join(" ")
}

export function validCodeLineAttribute(name: string, value: string) {
  if (name === "lineNumbers") return value === "true" || value === "false"
  return selections.some((key) => key === name) && lineSelection.test(value)
}

export function codeLinePresentation(meta: string | null | undefined, size: number) {
  const options = Object.fromEntries(
    Array.from(
      (meta ?? "").matchAll(/(?:^|\s)(highlight|focus|added|removed|lineNumbers)=([^\s]+)/g),
      ([, name, value]) => [name!, value!] as const,
    ).filter(([name, value]) => validCodeLineAttribute(name, value)),
  )
  if (!Object.keys(options).length) return
  const selected = Object.fromEntries(
    selections.map((name) => [
      name,
      options[name]?.split(",").map((part) => {
        const [from, to] = part.split("-")
        return { from: Number(from), to: Number(to ?? from) }
      }) ?? [],
    ]),
  )
  return {
    numbered: options.lineNumbers === "true",
    lines: Array.from({ length: size }, (_, index) =>
      selections.filter((name) =>
        selected[name]!.some(({ from, to }) => from <= index + 1 && index + 1 <= to),
      ),
    ),
    hasFocus: selected.focus!.length > 0,
  }
}
