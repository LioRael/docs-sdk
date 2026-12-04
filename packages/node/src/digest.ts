import { createHash } from "node:crypto"
import { canonicalJson } from "@docs-sdk-dev/reader"

export const digest = (value: string | Uint8Array) =>
  createHash("sha256").update(value).digest("hex")

/** Hash a canonical array without constructing a single string for the publication. */
export function digestCanonicalArray(values: readonly unknown[]) {
  const hash = createHash("sha256")
  function add(value: unknown) {
    if (!Array.isArray(value)) {
      hash.update(canonicalJson(value))
      return
    }
    hash.update("[")
    for (const [index, item] of value.entries()) {
      if (index) hash.update(",")
      add(item)
    }
    hash.update("]")
  }
  add(values)
  return hash.digest("hex")
}
