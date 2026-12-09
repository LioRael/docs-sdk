/** @jsxImportSource react */
"use client"

import { InteractiveNavigationTree } from "@docs-sdk-dev/react/navigation-tree"
import { view } from "./_shared/navigation-view"
import "./framework-navigation-tree.css"

export default function NavigationTreeExample() {
  return (
    <div className="framework-navigation-tree">
      <InteractiveNavigationTree
        view={view}
        label="Component reference example"
        documentKey="framework/components/code/code-block"
      />
    </div>
  )
}
