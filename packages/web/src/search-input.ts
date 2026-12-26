// Some input methods report the committed value twice, before a controlled component can render.
// Keep the pair local to its field. A deliberate query or retry never goes through this filter.
const commits = new WeakMap<EventTarget, string>()

export function shouldSearch(
  text: string,
  { event, composing, canceled }: { event?: Event; composing: boolean; canceled: boolean },
) {
  const field = event?.target
  if (field) {
    if (event.type === "compositionend") commits.set(field, text)
    else {
      const previous = commits.get(field)
      commits.delete(field)
      if (
        previous === text &&
        event.type === "input" &&
        "inputType" in event &&
        (event.inputType === "insertCompositionText" || event.inputType === "insertFromComposition")
      )
        return false
    }
  }
  return !composing && !canceled
}
