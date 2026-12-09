/** @jsxImportSource react */
"use client"

import { useState, useSyncExternalStore } from "react"
import { createAppearance } from "@docs-sdk-dev/web/appearance"
import { ThemeSwitcher } from "@docs-sdk-dev/react/client"
import "./_shared/demo.css"

export default function AppearanceExample() {
  const [preference] = useState(() => createAppearance())
  const { value } = useSyncExternalStore(
    preference.subscribe,
    preference.get,
    () => preference.initialState,
  )
  return (
    <div className="framework-demo">
      <ThemeSwitcher
        preference={preference}
        label="Example appearance"
        renderOption={(value) => value}
      />
      <output>Preference {value}</output>
    </div>
  )
}
