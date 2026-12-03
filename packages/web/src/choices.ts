export function createChoiceBehavior(
  values: readonly string[],
  options: {
    current(): string | undefined
    available(value: string): boolean
    select(value: string): void
  },
) {
  return {
    selected() {
      const current = options.current()
      if (current !== undefined)
        return values.includes(current) && options.available(current) ? current : null
      return values.find((value) => options.available(value)) ?? null
    },
    available(value: string) {
      return values.includes(value) && options.available(value)
    },
    select(value: string) {
      if (!values.includes(value) || !options.available(value)) return false
      options.select(value)
      return true
    },
  }
}
