import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

test("a distinct CSP-restricted preview origin reads and updates granted context fields and disposes on navigation", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const base = await mkdtemp(resolve(".docs-sdk/frame-"))
  const app = resolve(base, "app"),
    preview = resolve(base, "preview")
  await Promise.all([mkdir(app), mkdir(preview)])
  // These fixture files are written once both origins are known. HMR can otherwise
  // reload the host between the frame click and the context update.
  const host = await createServer({
    root: app,
    configFile: false,
    server: { hmr: false, host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  await host.listen()
  const hostOrigin = new URL(host.resolvedUrls!.local[0]!).origin
  const remote = await createServer({
    root: preview,
    configFile: false,
    server: {
      hmr: false,
      host: "127.0.0.1",
      port: 0,
      headers: {
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; connect-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors " +
          hostOrigin,
      },
    },
    logLevel: "error",
  })
  try {
    await remote.listen()
    const remoteOrigin = new URL(remote.resolvedUrls!.local[0]!).origin
    await writeFile(
      resolve(app, "index.html"),
      '<main></main><output id="radius"></output><button id="stop">End preview</button><script type="module" src="/main.js"></script>',
    )
    await writeFile(
      resolve(app, "main.js"),
      `
      import {createContextStore} from "@docs-sdk-dev/core/context"
      import {mountSandboxPreview} from "@docs-sdk-dev/solid/sandbox-preview"
      const store = createContextStore([{id:"radius",default:8},{id:"edition",default:"stable"},{id:"private",default:"hidden"}])
      const root = document.querySelector("main"), lifetime = new AbortController()
      store.subscribe("radius",v => document.querySelector("#radius").textContent = String(v))
      mountSandboxPreview(root,{src:${JSON.stringify(remoteOrigin)}+"/",origin:${JSON.stringify(remoteOrigin)},title:"External preview",
        context:store,read:["radius","edition"],write:["radius"],signal:lifetime.signal})
      document.querySelector("#stop").onclick=()=>lifetime.abort()
    `,
    )
    await writeFile(
      resolve(preview, "index.html"),
      '<p id="status">Loading</p><button id="edit">Change radius</button><button id="denied">Request edition change</button><script type="module" src="/frame.js"></script>',
    )
    await writeFile(
      resolve(preview, "frame.js"),
      `
      import {connectSandboxPreview} from "@docs-sdk-dev/solid/sandbox-preview"
      const lifetime=new AbortController()
      connectSandboxPreview(${JSON.stringify(hostOrigin)},lifetime.signal).then(ctx=>{
        const status=document.querySelector("#status")
        status.textContent=ctx.get("radius")+" "+ctx.get("edition")+" "+String(ctx.get("private"))
        ctx.subscribe("radius", value=>status.textContent="radius "+value)
        document.querySelector("#edit").onclick=()=>ctx.set("radius",12)
        document.querySelector("#denied").onclick=async()=>status.textContent="Allowed "+(await ctx.set("edition","next"))
      })
    `,
    )
    await page.goto(hostOrigin)
    const iframe = page.locator("iframe")
    await expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-same-origin")
    await expect(iframe).toHaveAttribute("referrerpolicy", "no-referrer")
    const frame = page.frameLocator("iframe")
    await expect(frame.locator("#status")).toHaveText("8 stable undefined")
    await frame.getByText("Change radius").click()
    await expect(page.locator("#radius")).toHaveText("12")
    await expect(frame.locator("#status")).toHaveText("radius 12")
    await frame.getByText("Request edition change").click()
    await expect(frame.locator("#status")).toHaveText("Allowed false")
    await page.getByText("End preview").click()
    await expect(iframe).toHaveCount(0)
  } finally {
    await remote.close()
    await host.close()
    await rm(base, { recursive: true, force: true })
  }
})
