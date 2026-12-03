import {
  createPersistenceRuntime,
  definePersistenceAdapter,
  type PersistenceLegacyKey,
} from "@docs-sdk-dev/core/context"

type RuntimeOptions = NonNullable<Parameters<typeof createPersistenceRuntime>[0]>

export interface CookiePersistenceOptions {
  readCookie(): string
  /** Browser document.cookie or a request-local Set-Cookie writer. */
  writeCookie?(cookie: string): void
  path?: string
  secure?: boolean
  sameSite?: "Strict" | "Lax" | "None"
  /** Browser cookie lifetime in seconds. Configure the record's expiration separately. */
  maxAge?: number
}

function cookieName(key: string) {
  const bytes = new TextEncoder().encode(key)
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")
  return "docs-sdk-" + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

export function createCookiePersistenceAdapter(options: CookiePersistenceOptions) {
  const path = options.path ?? "/"
  const sameSite = options.sameSite ?? "Lax"
  const maxAge = options.maxAge ?? 31_536_000
  if (!path.startsWith("/") || /[;,\x00-\x1f\x7f]/.test(path))
    throw new TypeError("Expected an absolute cookie path without delimiters.")
  if (!["Strict", "Lax", "None"].includes(sameSite) || (sameSite === "None" && !options.secure))
    throw new TypeError("SameSite=None requires Secure.")
  if (!Number.isSafeInteger(maxAge) || maxAge <= 0)
    throw new TypeError("Expected a positive cookie maxAge in seconds.")

  const attributes =
    "; Path=" + path + "; SameSite=" + sameSite + (options.secure ? "; Secure" : "")
  function write(key: string, value: string, age: number) {
    if (!options.writeCookie) throw new Error("This host cannot set preference cookies.")
    const cookie =
      cookieName(key) + "=" + encodeURIComponent(value) + "; Max-Age=" + age + attributes
    if (new TextEncoder().encode(cookie).length > 4096)
      throw new RangeError("The preference cookie exceeds 4096 bytes.")
    options.writeCookie(cookie)
  }
  return definePersistenceAdapter({
    id: "cookie",
    read(key) {
      const prefix = cookieName(key) + "="
      const entry = options
        .readCookie()
        .split(";")
        .map((cookie) => cookie.trimStart())
        .find((cookie) => cookie.startsWith(prefix))
      return entry === undefined ? undefined : decodeURIComponent(entry.slice(prefix.length))
    },
    write(key, record) {
      write(key, record, maxAge)
    },
    remove(key) {
      write(key, "", 0)
    },
  })
}

export interface BrowserPersistenceOptions extends RuntimeOptions {
  window?: Window
  cookie?: Omit<CookiePersistenceOptions, "readCookie" | "writeCookie">
  /** The exact mount path used by older Site releases, for example "/help/". */
  legacyBasePath?: string
  /** Opt in only when older Context records on this origin belong to this project. */
  migrateLegacyContext?: boolean
}

function webStorage(
  browser: Window,
  id: "local" | "session",
  legacyAddress: (key: PersistenceLegacyKey) => string | undefined,
) {
  const storage = () => (id === "local" ? browser.localStorage : browser.sessionStorage)
  const listeners = new Map<string, Set<() => void>>()
  let area: Storage | undefined
  function onStorage(event: StorageEvent) {
    if (event.storageArea !== area) return
    if (event.key === null) {
      for (const group of [...listeners.values()]) for (const listener of [...group]) listener()
      return
    }
    for (const listener of [...(listeners.get(event.key) ?? [])]) listener()
  }
  return definePersistenceAdapter({
    id,
    read: (key) => storage().getItem(key) ?? undefined,
    write: (key, record) => storage().setItem(key, record),
    remove: (key) => storage().removeItem(key),
    readLegacy(key) {
      const address = legacyAddress(key)
      return address === undefined ? undefined : (storage().getItem(address) ?? undefined)
    },
    removeLegacy(key) {
      const address = legacyAddress(key)
      if (address !== undefined) storage().removeItem(address)
    },
    ...(id === "local" && {
      subscribe(key: string, listener: () => void) {
        if (!listeners.size) {
          area = storage()
          browser.addEventListener("storage", onStorage)
        }
        let group = listeners.get(key)
        if (!group) listeners.set(key, (group = new Set()))
        group.add(listener)
        return () => {
          group.delete(listener)
          if (!group.size) listeners.delete(key)
          if (!listeners.size) {
            browser.removeEventListener("storage", onStorage)
            area = undefined
          }
        }
      },
    }),
  })
}

function browserCookie(browser: Window, options: BrowserPersistenceOptions["cookie"]) {
  const cookie = createCookiePersistenceAdapter({
    secure: browser.location.protocol === "https:",
    ...options,
    readCookie: () => browser.document.cookie,
    writeCookie: (value) => {
      browser.document.cookie = value
    },
  })
  const { BroadcastChannel: Channel, cookieStore } = browser as Window & {
    BroadcastChannel?: typeof BroadcastChannel
    cookieStore?: CookieStore
  }
  if (!Channel && !cookieStore) return cookie
  let channel: BroadcastChannel | undefined
  const listeners = new Map<string, Set<() => void>>()
  function notify(name: string) {
    for (const listener of [...(listeners.get(name) ?? [])]) listener()
  }
  function onCookieChange(event: CookieChangeEvent) {
    const names = new Set([...event.changed, ...event.deleted].map(({ name }) => name))
    for (const name of names) if (name !== undefined) notify(name)
  }
  return definePersistenceAdapter({
    ...cookie,
    write(key, record, context) {
      cookie.write(key, record, context)
      channel?.postMessage(cookieName(key))
    },
    remove(key, context) {
      cookie.remove(key, context)
      channel?.postMessage(cookieName(key))
    },
    subscribe(key, listener) {
      const name = cookieName(key)
      if (!listeners.size) {
        if (Channel) {
          channel = new Channel("docs-sdk:preferences")
          channel.onmessage = ({ data }) => {
            if (typeof data === "string") notify(data)
          }
        }
        cookieStore?.addEventListener("change", onCookieChange)
      }
      let group = listeners.get(name)
      if (!group) listeners.set(name, (group = new Set()))
      group.add(listener)
      return () => {
        group.delete(listener)
        if (!group.size) listeners.delete(name)
        if (!listeners.size) {
          channel?.close()
          channel = undefined
          cookieStore?.removeEventListener("change", onCookieChange)
        }
      }
    },
  })
}

/** Create one browser preference runtime per mounted host and active account. */
export function createBrowserPersistence(options: BrowserPersistenceOptions) {
  const {
    window: browser = globalThis.window,
    cookie,
    legacyBasePath,
    migrateLegacyContext,
    ...runtime
  } = options
  const adapters = [...(runtime.adapters ?? [])]
  if (browser) {
    const legacyAddress = ({ kind, id }: PersistenceLegacyKey) => {
      if (kind === "dimension" && legacyBasePath !== undefined)
        return "docs:" + legacyBasePath + ":" + id
      if (kind === "context" && migrateLegacyContext) return "docs-context:" + id
    }
    for (const id of ["local", "session"] as const)
      if (!adapters.some((adapter) => adapter.id === id))
        adapters.push(webStorage(browser, id, legacyAddress))
    if (!adapters.some((adapter) => adapter.id === "cookie"))
      adapters.push(browserCookie(browser, cookie))
  }
  return createPersistenceRuntime({ ...runtime, adapters })
}
