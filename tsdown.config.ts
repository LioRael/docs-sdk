import { defineConfig } from "tsdown"

export default defineConfig({
  workspace: {
    include: "packages/*",
    exclude: ["packages/editor", "packages/reader", "packages/linker", "packages/openapi"],
  },
  entry: ["src/**/*.ts", "src/**/*.tsx", "!src/**/*.d.ts"],
  format: "esm",
  platform: "node",
  target: "es2023",
  fixedExtension: false,
  unbundle: true,
  checks: { moduleLevelDirective: false },
  minify: false,
  sourcemap: true,
  // tsdown owns JavaScript output. Keep TypeScript declarations and its incremental state.
  clean: ["dist/**/*.js", "dist/**/*.js.map"],
  report: false,
  dts: false,
})
