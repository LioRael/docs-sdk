import { lookup } from "node:dns/promises"
import { get } from "node:https"
import { BlockList, isIP } from "node:net"
import { Readable } from "node:stream"

const restricted = new BlockList()
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  restricted.addSubnet(network, prefix)
for (const [network, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  restricted.addSubnet(network, prefix, "ipv6")
const global = new BlockList()
global.addSubnet("2000::", 3, "ipv6")

export function publicAddress(address: string) {
  const family = isIP(address)
  return family === 4
    ? !restricted.check(address, "ipv4")
    : family === 6 && global.check(address, "ipv6") && !restricted.check(address, "ipv6")
}

/** Connect to one validated address while retaining the HTTPS origin for SNI and certificate validation. */
export async function fetchPublicAsset(url: URL, signal: AbortSignal): Promise<Response> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "")
  const addresses = await lookup(hostname, { all: true, verbatim: true })
  signal.throwIfAborted()
  if (!addresses.length || addresses.some(({ address }) => !publicAddress(address)))
    throw new Error("Attachment origin did not resolve exclusively to public addresses.")
  const selected = addresses.find(({ family }) => family === 4) ?? addresses[0]!
  return new Promise<Response>((resolve, reject) => {
    const request = get(
      url,
      {
        agent: false,
        signal,
        family: selected.family,
        lookup: (_host, _options, answer) => answer(null, selected.address, selected.family),
        headers: { "accept-encoding": "identity" },
      },
      (incoming) => {
        const headers = new Headers()
        for (const [name, value] of Object.entries(incoming.headers)) {
          if (typeof value === "string") headers.set(name, value)
          else for (const item of value ?? []) headers.append(name, item)
        }
        const status = incoming.statusCode ?? 502
        const hasBody = status === 200
        if (!hasBody) incoming.destroy()
        resolve(
          new Response(hasBody ? (Readable.toWeb(incoming) as ReadableStream<Uint8Array>) : null, {
            status,
            headers,
          }),
        )
      },
    )
    request.once("error", reject)
  })
}
