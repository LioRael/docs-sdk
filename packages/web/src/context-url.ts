export function contextParameter(key: string) {
  return key === "packageManager" ? "pm" : "ctx." + key
}
