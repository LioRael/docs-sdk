import type { Context } from "./semantic.js"

type MatchValue<Value extends string = string> = Value | readonly Value[] | null

export type ConditionMatch<Selection = Context> = {
  readonly [Name in keyof Selection]?: MatchValue<Extract<Selection[Name], string>>
}

export type Condition<Selection = Context> =
  | ConditionMatch<Selection>
  | readonly ["all" | "any", ...Condition<Selection>[]]
  | readonly ["not", Condition<Selection>]

export function match<const Rules extends ConditionMatch>(rules: Rules): Rules {
  return rules
}

export function all<const Rules extends readonly Condition[]>(...rules: Rules) {
  return ["all", ...rules] as const
}

export function any<const Rules extends readonly Condition[]>(...rules: Rules) {
  return ["any", ...rules] as const
}

export function not<const Rule extends Condition>(rule: Rule) {
  return ["not", rule] as const
}

function isConditionExpression(rule: Condition): rule is Exclude<Condition, ConditionMatch> {
  return Array.isArray(rule)
}

export function ownContextValue(context: Context, name: string) {
  return Object.hasOwn(context, name) ? context[name] : undefined
}

function matchesValue(expected: MatchValue | undefined, value: string | undefined) {
  if (expected === null) return value === undefined
  if (typeof expected === "string") return expected === value
  return value !== undefined && expected?.includes(value) === true
}

export function matchesCondition(rule: Condition | undefined, context: Context): boolean {
  if (rule === undefined) return true
  if (isConditionExpression(rule)) {
    const [operator, ...items] = rule
    switch (operator) {
      case "all":
        return items.every((item) => matchesCondition(item, context))
      case "any":
        return items.some((item) => matchesCondition(item, context))
      case "not":
        return !matchesCondition(rule[1], context)
    }
  }
  return Object.entries(rule).every(([name, expected]) =>
    matchesValue(expected, ownContextValue(context, name)),
  )
}

/** A published document can carry a legacy exact match and an authored condition. */
export function documentApplies(
  page: { availability?: Context; when?: Condition },
  context: Context,
): boolean {
  return matchesCondition(page.availability, context) && matchesCondition(page.when, context)
}

/** Reduce a condition against a settled prefix of the Dimension graph. */
export function remainingCondition(
  rule: Condition | undefined,
  context: Context,
  settled: ReadonlySet<string>,
): Condition | boolean {
  if (rule === undefined) return true
  if (isConditionExpression(rule)) {
    const [operator, ...items] = rule
    if (operator === "not") {
      const item = remainingCondition(rule[1], context, settled)
      return typeof item === "boolean" ? !item : ["not", item]
    }
    const remaining: Condition[] = []
    const identity = operator === "all"
    for (const item of items) {
      const reduced = remainingCondition(item, context, settled)
      if (typeof reduced !== "boolean") remaining.push(reduced)
      else if (reduced !== identity) return reduced
    }
    return remaining.length ? [operator, ...remaining] : identity
  }
  const remaining: [string, MatchValue | undefined][] = []
  for (const [name, expected] of Object.entries(rule)) {
    if (!settled.has(name)) remaining.push([name, expected])
    else if (!matchesValue(expected, ownContextValue(context, name))) return false
  }
  return remaining.length ? Object.fromEntries(remaining) : true
}

export function conditionReferences(
  rule: Condition | undefined,
  fail: (message: string) => never,
  visit: (name: string, values: readonly string[]) => void,
) {
  const visiting = new Set<object>()
  function walk(node: unknown) {
    if (!node || typeof node !== "object" || visiting.has(node))
      return fail("Expected an acyclic condition expression.")
    visiting.add(node)
    if (Array.isArray(node)) {
      const elements: readonly unknown[] = node
      const [operator, ...items] = elements
      if (
        (operator === "not" && items.length !== 1) ||
        (operator !== "not" && operator !== "all" && operator !== "any")
      )
        return fail("Expected all, any, or not with one operand.")
      items.forEach(walk)
    } else {
      if (Object.getPrototypeOf(node) !== Object.prototype && Object.getPrototypeOf(node) !== null)
        return fail("Expected a condition object.")
      for (const [name, value] of Object.entries(node)) {
        if (value === null) visit(name, [])
        else if (typeof value === "string") visit(name, [value])
        else if (
          Array.isArray(value) &&
          value.length &&
          Array.from(value).every((item) => typeof item === "string")
        )
          visit(name, value)
        else return fail("Expected a value, a non-empty list of values, or null for " + name + ".")
      }
    }
    visiting.delete(node)
  }
  if (rule !== undefined) walk(rule)
}

/** A materialized projection records absent keys by omission across the candidate family. */
export function selectContextProjection<T extends { context: Context }>(
  candidates: readonly T[],
  context: Context,
  baseline?: Context,
): T | undefined {
  const keys = [
    ...new Set([
      ...Object.keys(baseline ?? {}),
      ...candidates.flatMap((candidate) => Object.keys(candidate.context)),
    ]),
  ]
  return candidates.find((candidate) =>
    keys.every(
      (name) => ownContextValue(candidate.context, name) === ownContextValue(context, name),
    ),
  )
}
