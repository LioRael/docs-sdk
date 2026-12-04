export function isSourceAssetPath(path: string) {
  return (
    typeof path === "string" &&
    !/[\\:?#%\x00-\x1f]/.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== "..")
  )
}
