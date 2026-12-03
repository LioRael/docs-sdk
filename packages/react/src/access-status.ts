import { createElement, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import type { ThemeAccessProps } from "@docs-sdk-dev/web/theme"
import { uiSdkTheme, type ReactDocsTheme } from "./theme.js"

export type DocsAccessProps = Omit<ThemeAccessProps<ReactNode>, "children"> & {
  theme?: ReactDocsTheme
}

/** Render account controls and statuses selected by the host's authorization boundary. */
export function DocsAccess({ theme = uiSdkTheme, ...access }: DocsAccessProps): ReactNode {
  function render(
    slot: "SignIn" | "UserMenu" | "AccessDenied" | "UpgradeRequired" | "ProtectedContent",
    children: ReactNode,
  ) {
    const Slot = theme[slot]
    return Slot ? createElement(Slot, { ...access, children }) : children
  }
  const action = (href: string, label: string) =>
    createElement(Button, { render: createElement("a", { href }) }, label)
  if (access.status === "denied")
    return render(
      "AccessDenied",
      createElement("p", null, "You don’t have access to this content."),
    )
  if (access.status === "locked") {
    const upgrade =
      access.upgrade && render("UpgradeRequired", action(access.upgrade, "View plans"))
    return render(
      "ProtectedContent",
      createElement("section", null, createElement("p", null, "This content is locked."), upgrade),
    )
  }
  if (access.status === "sign-in" || (!access.account && access.login))
    return render(
      "SignIn",
      access.login
        ? action(access.login, "Sign in")
        : createElement("p", null, "Sign in to continue."),
    )
  if (!access.account) return null
  return render(
    "UserMenu",
    createElement(
      "div",
      null,
      access.account.name && createElement("span", null, access.account.name),
      access.logout &&
        createElement(
          "form",
          { action: access.logout, method: "post" },
          createElement(Button, { type: "submit" }, "Sign out"),
        ),
    ),
  )
}
