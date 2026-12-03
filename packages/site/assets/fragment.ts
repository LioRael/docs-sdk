export function fragment(hash = location.hash) {
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return ""
  }
}
