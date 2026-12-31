const commands = {
  npm: "npm install",
  pnpm: "pnpm add",
  yarn: "yarn add",
  bun: "bun add",
} as const

export function packageInstallCommands(packages: readonly string[], dev = false) {
  const suffix = (dev ? " -D " : " ") + packages.join(" ")
  return {
    npm: commands.npm + suffix,
    pnpm: commands.pnpm + suffix,
    yarn: commands.yarn + suffix,
    bun: commands.bun + suffix,
  }
}
