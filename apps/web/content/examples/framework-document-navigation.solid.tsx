import {
  Breadcrumb,
  Navigation,
  Pagination,
  createNavigationBehavior,
} from "@docs-sdk-dev/solid/navigation"
import { view } from "./_shared/navigation-view"
import "./_shared/demo.css"

export default function DocumentNavigationExample() {
  const state = createNavigationBehavior(view, "framework/components/code/code-block")
  return (
    <div class="framework-demo">
      <Navigation.Root aria-label="Example navigation">
        <Navigation.Tree state={state} />
      </Navigation.Root>
      <Breadcrumb label="Reference breadcrumb" state={state} />
      <Pagination label="Adjacent component" state={state} />
    </div>
  )
}
