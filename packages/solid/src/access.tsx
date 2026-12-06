import { createMemo } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { englishLabels, type Labels } from "@docs-sdk-dev/web/client-labels"
import type { ThemeAccessProps } from "@docs-sdk-dev/web/theme"
import type { JSX } from "@solidjs/web"
import { uiSdkTheme, type SolidDocsTheme } from "./theme.js"

type AccessPresentation = Omit<ThemeAccessProps<JSX.Element>, "children" | "labels">

export interface DocsAccessProps extends AccessPresentation {
  theme?: SolidDocsTheme
  labels?: Labels
}

/** Render account controls or an access status selected by the host. */
export function DocsAccess(props: DocsAccessProps) {
  const content = createMemo(() => {
    const { theme, labels, ...access } = props
    return access.status ? (
      <AccessStatus auth={access} theme={theme ?? uiSdkTheme} labels={labels ?? englishLabels} />
    ) : (
      <AccessActions auth={access} theme={theme ?? uiSdkTheme} labels={labels ?? englishLabels} />
    )
  })
  return <>{content()}</>
}

export function AccessLink(props: { href: string; text: string }) {
  return (
    <Button
      class="docs-access-link"
      render={(attributes) => <a {...attributes} href={props.href} />}
    >
      {props.text}
    </Button>
  )
}

function AccessActions(props: { auth: AccessPresentation; theme: SolidDocsTheme; labels: Labels }) {
  const rendered = createMemo(() => {
    const { auth, theme, labels } = props
    const Region = auth.account ? theme.UserMenu : theme.SignIn
    const action = auth.account ? (
      auth.logout ? (
        <details class="docs-access-menu">
          <summary>{auth.account.name ?? labels.accessAccount}</summary>
          <form method="post" action={auth.logout}>
            <Button type="submit" data-agent-confirm={labels.accessSignOut}>
              {labels.accessSignOut}
            </Button>
          </form>
        </details>
      ) : (
        <span>{auth.account.name ?? labels.accessAccount}</span>
      )
    ) : (
      auth.login && <AccessLink href={auth.login} text={labels.accessSignIn} />
    )
    return Region ? (
      <Region {...auth} labels={labels}>
        {action}
      </Region>
    ) : (
      action
    )
  })
  return <>{rendered()}</>
}

function AccessStatus(props: { auth: AccessPresentation; theme: SolidDocsTheme; labels: Labels }) {
  const rendered = createMemo(() => {
    const { auth, theme, labels } = props
    const Region =
      auth.status === "sign-in"
        ? theme.SignIn
        : auth.status === "denied"
          ? theme.AccessDenied
          : (theme.UpgradeRequired ?? theme.ProtectedContent)
    const action =
      auth.status === "sign-in"
        ? [auth.login, labels.accessSignIn]
        : auth.status === "denied"
          ? [auth.denied, labels.accessOptions]
          : [auth.upgrade, labels.accessUpgrade]
    const notice =
      auth.status === "sign-in"
        ? labels.accessSignInNotice
        : auth.status === "denied"
          ? labels.accessDeniedNotice
          : labels.accessLockedNotice
    const body = (
      <div class="docs-access-status">
        <p>{notice}</p>
        {action[0] && <AccessLink href={action[0]} text={action[1]!} />}
      </div>
    )
    return Region ? (
      <Region {...auth} labels={labels}>
        {body}
      </Region>
    ) : (
      body
    )
  })
  return <>{rendered()}</>
}
