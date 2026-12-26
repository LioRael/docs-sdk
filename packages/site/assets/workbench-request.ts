export async function request<T>(
  operation: string,
  data: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/__docs/workbench/" + operation, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  })
  const result: unknown = await response.json()
  if (!response.ok)
    throw new Error(
      result && typeof result === "object" && "error" in result && typeof result.error === "string"
        ? result.error
        : response.statusText,
    )
  return result as T
}
