import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import { extname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { isPublicationPath } from "@docs-sdk-dev/reader"
import { defineConfig } from "vite"

const publication = fileURLToPath(new URL("./publication/dist/site/", import.meta.url))

export default defineConfig({
  publicDir: false,
  plugins: [
    {
      name: "headless-example-publication",
      configureServer(server) {
        server.middlewares.use("/publication", (request, response, next) => {
          const path = request.url?.slice(1).split("?")[0]
          if (!path || !isPublicationPath(path)) return next()
          const extension = extname(path)
          if (extension !== ".md" && extension !== ".json") return next()
          const target = resolve(publication, path)
          void stat(target)
            .then((file) => {
              if (!file.isFile()) return next()
              response.setHeader(
                "content-type",
                extension === ".json" ? "application/json" : "text/markdown; charset=utf-8",
              )
              createReadStream(target)
                .on("error", () => response.destroy())
                .pipe(response)
            })
            .catch(() => next())
        })
      },
    },
  ],
})
