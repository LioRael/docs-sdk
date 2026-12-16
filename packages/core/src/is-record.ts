/** Whether a value is a non-null object that is not an array, such as parsed JSON or a config literal. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
