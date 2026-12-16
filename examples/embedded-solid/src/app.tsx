import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import type { Manifest } from "@docs-sdk-dev/reader"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { projectContent } from "@docs-sdk-dev/core/content"
import { useComposedView } from "@docs-sdk-dev/solid/composition"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { signInPlacement, extensions } from "../../content/src/sign-in.ts"
import accountIndex from "virtual:product-help"
import { ProductHelp } from "./help.tsx"

const base = new URL("/", location.origin)
const readText = async (path: string) => {
  const response = await fetch(new URL(path, base))
  if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`)
  return response.text()
}
const manifest = JSON.parse(await readText("manifest.json")) as Manifest
const runtime = createDocsRuntime({ reader: { manifest, readText } })
const accountReader = createSemanticReader(accountIndex)
function AccountHelp(props: { locale: string }) {
  const view = useComposedView(
    () => signInPlacement("help-panel", props.locale),
    () => accountReader,
    extensions,
  )
  return (
    <article>
      <pre>{projectContent(view().content).markdown}</pre>
    </article>
  )
}
const route = () => ({ scope: "guide", id: location.hash.slice(1) || "getting-started" })
const [identity, setIdentity] = createSignal(route())
window.addEventListener("hashchange", () => setIdentity(route()))
render(
  () => (
    <>
      <nav aria-label="Help topics">
        {manifest.documents
          .filter((page) => page.identity.scope === "guide")
          .map((page) => (
            <a href={"#" + page.identity.id}>{page.title} </a>
          ))}
      </nav>
      <nav aria-label="Account help">
        <a href="#sign-in/en">Sign in</a> ·{" "}
        <a href="#sign-in/zh" lang="zh">
          登录
        </a>
      </nav>
      {["sign-in/en", "sign-in/zh"].includes(identity().id) ? (
        <AccountHelp locale={identity().id.slice(8)} />
      ) : (
        <ProductHelp runtime={runtime} identity={identity()} />
      )}
    </>
  ),
  document.querySelector("main")!,
)
