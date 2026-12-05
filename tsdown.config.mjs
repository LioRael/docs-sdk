import { resolve } from "node:path"
import { defineConfig } from "tsdown"

export default defineConfig(({ watch }) => ({
  workspace: "packages/*",
  entry: ["src/**/*.ts", "src/**/*.tsx", "!src/**/*.d.ts"],
  format: "esm",
  platform: "node",
  target: "es2023",
  fixedExtension: false,
  unbundle: true,
  checks: { moduleLevelDirective: false },
  minify: false,
  sourcemap: true,
  clean: watch ? ["dist/**/*.js", "dist/**/*.js.map"] : ["dist/**"],
  plugins: watch && {
    name: "watch-package-entries",
    tsdownConfig(config) {
      // Watching the entry files alone can miss newly created sources.
      return { watch: resolve(config.cwd ?? ".", "src") }
    },
  },
  report: false,
  dts: false,
}))
