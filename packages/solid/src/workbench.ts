/** @deprecated Install Docs Site and use its CLI to start the Workbench. */
export async function buildWorkbench(): Promise<string> {
  const adapter = "@docs-sdk-dev/site-solid/workbench"
  return (await import(adapter)).buildWorkbench()
}
