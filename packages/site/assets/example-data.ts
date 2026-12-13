/** Decode a JSON attribute emitted by the publication compiler for a trusted example. */
export function exampleData<T>(value: string | undefined): T | undefined {
  return value ? (JSON.parse(value) as T) : undefined
}
