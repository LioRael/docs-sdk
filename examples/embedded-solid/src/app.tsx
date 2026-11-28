import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import type { Manifest } from "@docs-sdk-dev/core/reader"
import { ProductHelp } from "./help.tsx"

const base = new URL("/", location.origin)
const readText = async (path: string) => {
  const response = await fetch(new URL(path, base))
  if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`)
  return response.text()
}
const manifest: Manifest = JSON.parse(await readText("manifest.json"))
const route = () => ({ scope: "guide", id: location.hash.slice(1) || "getting-started" })
const [identity, setIdentity] = createSignal(route())
window.addEventListener("hashchange", () => setIdentity(route()))
render(() => <><nav aria-label="Help topics">{manifest.documents.filter(page => page.identity.scope === "guide")
  .map(page => <a href={"#" + page.identity.id}>{page.title} </a>)}</nav>
  <ProductHelp manifest={manifest} identity={identity()} readText={readText} />
</>, document.querySelector("main")!)
