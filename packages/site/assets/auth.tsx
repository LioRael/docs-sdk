import { createMemo } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { input } from "@ui-sdk/core/input"
import { createParts } from "@ui-sdk/solid/primitive"
import type { SiteAuthPresentation } from "@docs-sdk-dev/node/internal/site-build"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"
import type { Labels } from "@docs-sdk-dev/web/labels"

// The Solid Input adapter reads client-only text composition state at module initialization.
const SearchInput = createParts(input, { root: "input" }).Root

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

export function AccessActions(props: {
  auth: SiteAuthPresentation
  theme: SolidDocsTheme
  labels: Labels
}) {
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

export function AccessStatus(props: {
  auth: SiteAuthPresentation
  theme: SolidDocsTheme
  labels: Labels
}) {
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
          : [auth.upgrade, labels.accessOptions]
    const body = (
      <div class="docs-access-status">
        <p>{auth.status === "sign-in" ? labels.accessSignInNotice : labels.accessDeniedNotice}</p>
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

export function AccessSearch(props: {
  search: NonNullable<SiteAuthPresentation["search"]>
  labels: Labels
}) {
  return (
    <>
      <form method="get" action="/api/docs/search-page" class="docs-access-search">
        <SearchInput
          type="search"
          name="q"
          aria-label={props.labels.searchQuery}
          defaultValue={props.search.query}
          maxlength={500}
          render={(attributes) => <input {...attributes} value={props.search.query} />}
        />
        <Button type="submit">{props.labels.search}</Button>
      </form>
      {props.search.results.length > 0 ? (
        <ol class="docs-access-results">
          {props.search.results.map((result) => (
            <li>
              <a href={result.route}>
                {result.title}
                {result.heading && <> · {result.heading}</>}
              </a>
              <p>{result.snippet}</p>
            </li>
          ))}
        </ol>
      ) : (
        props.search.query && (
          <p>{props.labels.searchNoResults.replace("{query}", props.search.query)}</p>
        )
      )}
    </>
  )
}
