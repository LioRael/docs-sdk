export default function DocumentCounter(props: {
  value: number
  onValueChange(value: number): void
}) {
  const button = document.createElement("button")
  const update = (next: typeof props) => {
    props = next
    button.textContent = "Increase instance radius"
  }
  button.onclick = () => props.onValueChange(props.value + 1)
  update(props)
  return { button, update }
}
